const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

function load(file, imports = {}) {
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,
  }}).outputText;
  const module={exports:{}};
  new Function('require','module','exports',js)(name=>imports[name],module,module.exports);
  return module.exports;
}
const api=load('../../packages/api-client/index.ts');
const {LightCommands}=load('services/lightCommands.ts',{'../../../packages/api-client':api});
const {dashboardRooms,roomAppears,roomValues}=load('utils/roomControl.ts');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const rgb=(r,g,b)=>({r,g,b});
const state=(extra={})=>({power:true,brightness:30,color:rgb(255,255,255),effect:{name:'static',periodMs:2000},bootId:'boot',revision:1,...extra});

function controls(transport,concurrency=3) {
  const confirmed=new Map(),pending=new Map();
  const coordinator=new LightCommands({
    transport, snapshot:id=>confirmed.get(id)??state(), online:()=>true,
    observe:async(id,value)=>confirmed.set(id,value), pending:(id,value)=>pending.set(id,value),
  },concurrency,5);
  return {coordinator,confirmed,pending};
}
test('dashboard shows each member once and counts partial, empty and offline rooms correctly',()=>{
  const light=(id,status,extra)=>({id,status,stateIsStale:status!=='online',lastKnownState:state(extra)});
  const devices=[light('a','online',{brightness:20}),light('b','unavailable'),light('c','online',{brightness:40}),light('d','online',{power:false})];
  const {cards,ungrouped}=dashboardRooms([{id:'r',members:['a','b','c','d']},{id:'empty',members:[]}],devices);
  assert.deepEqual(ungrouped,[]);
  assert.equal(cards[0].status,'Partially online');
  assert.equal(roomAppears(cards[0].status,'Online'),true);
  assert.equal(roomAppears(cards[0].status,'Offline'),true);
  assert.equal(roomAppears(cards[1].status,'Online'),false);
  const group=roomValues(cards[0].members,{});
  assert.equal(group.power,'Mixed');
  assert.equal(group.brightness,30);
  assert.equal(group.mixedBrightness,true);
  assert.deepEqual(group.lit.map(light=>light.id),['a','c']);
});
test('newer individual and room actions supersede only their overlapping properties',async()=>{
  const writes=[];
  let waiting;
  const {coordinator,confirmed,pending}=controls(()=>({
    supportsGuard:async()=>true,read:async()=>state(),
    send:(patch,guard)=>{
      writes.push({patch,guard});
      return writes.length===1 ? new Promise(resolve=>{waiting=resolve;})
        : Promise.resolve(state({...patch,revision:guard.revision+1}));
    },
  }));
  const purple=coordinator.update('lamp',{color:rgb(100,0,180)},true,{room:true});
  await tick();
  const brightness=coordinator.update('lamp',{brightness:85},false,{room:true});
  const warm=coordinator.update('lamp',{color:rgb(255,140,20)},true);
  const blue=coordinator.update('lamp',{color:rgb(0,50,255)},true,{room:true});
  assert.equal(await purple,'superseded');
  assert.equal(await warm,'superseded');
  assert.deepEqual(pending.get('lamp'),{brightness:85,color:rgb(0,50,255)});
  waiting(state({color:rgb(100,0,180),revision:2}));
  assert.equal(await blue,'confirmed');
  assert.equal(await brightness,'confirmed');
  assert.equal(writes[1].guard.revision,2);
  assert.deepEqual(writes[1].patch,{brightness:85,color:rgb(0,50,255)});
  assert.equal(confirmed.get('lamp').brightness,85);
});
test('ambiguous responses reconcile before new intent and never replay superseded values',async()=>{
  let rejectFirst;
  const writes=[];
  const {coordinator}=controls(()=>({
    supportsGuard:async()=>true,read:async()=>state({revision:2,color:rgb(10,0,20)}),
    send:(patch,guard)=>{
      writes.push({patch,guard});
      return writes.length===1?new Promise((_,reject)=>{rejectFirst=reject;}):Promise.resolve(state({...patch,revision:3}));
    },
  }));
  const original=coordinator.update('lamp',{color:rgb(10,0,20)},true,{room:true});
  await tick();
  const next=coordinator.update('lamp',{color:rgb(20,0,10)},true);
  rejectFirst(new Error('response timed out'));
  assert.equal(await original,'superseded');
  assert.equal(await next,'confirmed');
  assert.equal(writes.length,2);
  assert.equal(writes[1].guard.revision,2);
  assert.deepEqual(writes[1].patch,{color:rgb(20,0,10)});
});
test('a boot change drops captured intent, and a stale revision reconciles and retries once',async()=>{
  for(const rebooted of [false,true]) {
    const writes=[];
    const {coordinator}=controls(()=>({
      supportsGuard:async()=>true,read:async()=>state({revision:2,bootId:rebooted?'reboot':'boot'}),
      send:async(patch,guard)=>{
        writes.push(guard);
        if(writes.length===1) throw new api.DeviceRequestError(409,'state_changed');
        return state({...patch,revision:3});
      },
    }));
    assert.equal(await coordinator.update('strip',{power:false},true,{room:true}),rebooted?'failed':'confirmed');
    assert.deepEqual(writes.map(value=>value.revision),rebooted?[1]:[1,2]);
  }
});
test('fan-out bounds concurrency and skips a light removed while queued',async()=>{
  let retained=true,active=0,peak=0;
  const releases=[];
  const {coordinator}=controls(()=>({
    supportsGuard:async()=>true,read:async()=>state(),
    send:async patch=>{
      peak=Math.max(peak,++active);
      await new Promise(resolve=>releases.push(resolve));
      active--;
      return state(patch);
    },
  }),2);
  const requests=['lamp','strip','removed'].map(id=>coordinator.update(id,{power:false},true,
    {room:true,valid:()=>id!=='removed' || retained}));
  await tick();
  assert.equal(active,2);
  retained=false;
  releases.forEach(release=>release());
  assert.deepEqual(await Promise.all(requests),['confirmed','confirmed','unavailable']);
  assert.equal(peak,2);
});
test('older firmware keeps individual controls and reports unsupported room actions',async()=>{
  const writes=[];
  const {coordinator}=controls(()=>({
    supportsGuard:async()=>false,read:async()=>state(),
    send:async(patch,guard)=>{writes.push({patch,guard});return state(patch);},
  }));
  assert.equal(await coordinator.update('lamp',{power:false},true,{room:true}),'unsupported');
  assert.equal(await coordinator.update('lamp',{brightness:50},true),'confirmed');
  assert.deepEqual(writes,[{patch:{brightness:50},guard:undefined}]);
});

test('a gesture flush retains only fields still owned by that gesture',async()=>{
  const {coordinator}=controls(()=>({
    supportsGuard:async()=>true,read:async()=>state(),send:async(patch,guard)=>state({...patch,revision:guard.revision+1}),
  }));
  const colour=rgb(70,0,90);
  const gesture={color:colour,effect:{name:'static',periodMs:2000}};
  const sent=coordinator.update('lamp',gesture,true,{room:true});
  const retain=coordinator.capture('lamp',gesture);
  await sent;
  await coordinator.update('lamp',{effect:{name:'pulse',periodMs:2000}},true);
  assert.deepEqual(retain({...gesture,color:rgb(80,0,95)}),{color:rgb(80,0,95)});
});
