const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

function load(file, imports = {}) {
  const js = ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true,
  }}).outputText;
  const module = {exports:{}};
  new Function('require','module','exports',js)(name=>{
    assert.ok(Object.hasOwn(imports,name),name);
    return imports[name];
  },module,module.exports);
  return module.exports;
}
const {RoomStore} = load('services/roomStore.ts',{
  './deviceIcons':load('services/deviceIcons.ts'),
  '@react-native-async-storage/async-storage':{},
});
const device = (number,productType='lamp')=>({id:'euphoria-'+number.toString(16).padStart(12,'0'),productType,name:'Light '+number,status:'unavailable'});
const draft = (name,members=[])=>({name,icon:'sofa',members});

function fixture() {
  let saved = null;
  const lights = Array.from({length:12},(_,i)=>device(i+1,i%2===0?'lamp':'strip'));
  const storage = {getItem:async()=>saved,setItem:async(_key,value)=>{saved=value;}};
  return {lights,storage,store:new RoomStore(()=>lights,storage)};
}

test('persists stable rooms and the order of unique physical lights, including offline strips',async()=>{
  const {lights,storage,store}=fixture();
  await store.load();
  const ordered=[lights[1].id,lights[0].id];
  const id=await store.create(draft('  Living room  ',[...ordered,ordered[0]]));
  const empty=await store.create(draft('Office'));
  const reopened=new RoomStore(()=>lights,storage);
  await reopened.load();
  assert.deepEqual(reopened.list(),[
    {id,revision:1,name:'Living room',icon:'sofa',members:ordered},
    {id:empty,revision:1,name:'Office',icon:'sofa',members:[]},
  ]);
  await assert.rejects(reopened.create(draft('LIVING ROOM')),/already has that name/);
  await assert.rejects(reopened.create(draft('Hall',[ordered[0]])),/already belongs/);
  await assert.rejects(reopened.add(empty,1,[device(50).id]),/no longer registered/);
});

test('rejects over-capacity and stale concurrent adds, then prunes a removed registered light',async()=>{
  const {lights,store}=fixture();
  await store.load();
  await assert.rejects(store.create(draft('Too many',lights.slice(0,11).map(light=>light.id))),/up to 10/);
  const id=await store.create(draft('Workshop',lights.slice(0,9).map(light=>light.id)));
  const results=await Promise.allSettled([store.add(id,1,[lights[9].id]),store.add(id,1,[lights[10].id])]);
  assert.deepEqual(results.map(result=>result.status),['fulfilled','rejected']);
  assert.match(results[1].reason.message,/changed/);
  await assert.rejects(store.add(id,2,[lights[11].id]),/up to 10/);
  lights.shift();
  await store.pruneMissingLights();
  assert.equal(store.list()[0].revision,3);
  assert.equal(store.list()[0].members.length,9);
});

test('keeps the last saved room after an assignment write fails so it can be retried',async()=>{
  const {lights,storage,store}=fixture();
  await store.load();
  const id=await store.create(draft('Studio'));
  const write=storage.setItem;
  storage.setItem=async()=>{throw new Error('Storage unavailable');};
  await assert.rejects(store.add(id,1,[lights[0].id]),/Storage unavailable/);
  assert.deepEqual(store.list()[0].members,[]);
  storage.setItem=write;
  await store.add(id,1,[lights[0].id]);
  assert.deepEqual(store.list()[0].members,[lights[0].id]);
});

test('moves a light atomically, rejects stale room changes, and leaves lights registered on room removal',async()=>{
  const {lights,store}=fixture();
  await store.load();
  const source=await store.create(draft('Living room',[lights[0].id]));
  const target=await store.create(draft('Office',[lights[1].id]));
  await store.edit(source,1,{name:'  Studio  ',icon:'office'});
  await assert.rejects(store.move(source,1,target,1,lights[0].id),/room changed/);
  await assert.rejects(store.edit(source,2,{name:' office '}),/already has that name/);
  await store.move(source,2,target,1,lights[0].id);
  assert.deepEqual(store.list().map(room=>[room.name,room.members]),[
    ['Studio',[]],['Office',[lights[1].id,lights[0].id]],
  ]);
  await store.removeMembers(target,2,[lights[1].id]);
  await store.removeRoom(target,3);
  assert.equal(store.list().length,1);
  assert.equal(lights.length,12);
});

test('a room schedule guard prevents changes without leaving a partial move',async()=>{
  const {lights,storage}=fixture();
  const store=new RoomStore(()=>lights,storage,async(before,after,save)=>{
    if (before.some(room=>room.id==='room-2' &&
        !after.some(next=>next.id===room.id && next.revision===room.revision))) throw new Error('Schedule reconciliation required');
    await save();
  });
  await store.load();
  const source=await store.create(draft('Studio',[lights[0].id]));
  const target=await store.create(draft('Office'));
  await assert.rejects(store.move(source,1,target,1,lights[0].id),/reconciliation/);
  await assert.rejects(store.removeRoom(target,1),/reconciliation/);
  assert.deepEqual(store.list().map(room=>[room.id,room.members]),[[source,[lights[0].id]],[target,[]]]);
});
