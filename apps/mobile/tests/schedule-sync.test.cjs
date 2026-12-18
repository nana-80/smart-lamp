const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

function load(file, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', source)(name => {
    assert.ok(Object.hasOwn(dependencies, name), 'Unexpected dependency ' + name);
    return dependencies[name];
  }, module, module.exports);
  return module.exports;
}

test('schedule changes and deletions wait for each target independently across app restarts', async () => {
  const records = new Map();
  const draftUtils = load('utils/scheduleDraft.ts');
  const conflicts = load('utils/scheduleConflicts.ts', {'./scheduleDraft': draftUtils});
  const received = new Map();
  let stripAvailable = false;
  const openStore = () => load('services/scheduleDrafts.ts', {
    '../utils/scheduleDraft': draftUtils,
    '../utils/scheduleConflicts': conflicts,
    './roomStore': {readLocalRooms: async()=>[]},
    '../../../packages/api-client': { DeviceRequestError: class extends Error {} },
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: { getItem: async key => records.get(key), setItem: async (key, value) => records.set(key, value) },
    },
    './secureDevice': {
      secureDevice: target => ({
        newCommandId: async () => 'command',
        client: { syncSchedule: async (_id, _command, definition) => {
          if (target === 'strip' && !stripAvailable) throw new Error('offline');
          received.set(target, definition);
        } },
      }),
    },
  });
  let store = openStore();
  const targets = new Set(['lamp', 'strip']);
  await store.changeScheduleDraft('morning', {
    ...draftUtils.newScheduleDraft(), id: 'morning', name: 'Morning', targetIds: [...targets],
  });
  await store.syncSchedules(targets);
  assert.equal(received.get('lamp').enabled, true);
  assert.deepEqual((await store.loadScheduleDeliveries()).map(item => item.target), ['strip']);

  store = openStore();
  await store.changeScheduleDraft('morning', null);
  await store.syncSchedules(targets);
  assert.equal(received.get('lamp'), null);
  assert.deepEqual(await store.loadScheduleDrafts(), []);
  assert.deepEqual((await store.loadScheduleDeliveries()).map(item => [item.target, item.definition]), [['strip', null]]);

  stripAvailable = true;
  await openStore().syncSchedules(targets);
  assert.equal(received.get('strip'), null);
  assert.deepEqual(await store.loadScheduleDeliveries(), []);
});

function roomFixture() {
  const storage = new Map();
  const draftUtils = load('utils/scheduleDraft.ts');
  const conflicts = load('utils/scheduleConflicts.ts', {'./scheduleDraft': draftUtils});
  const devices = [{id:'lamp', name:'Pendant', status:'online'},{id:'strip', name:'Strip', status:'online'}];
  const entries = new Map(devices.map(({id})=>[id,new Map()]));
  const operations = [];
  let rooms = [{id:'room-1', members:['lamp']},{id:'room-2', members:['strip']}];
  let blockDelete = false;
  const open = () => load('services/scheduleDrafts.ts',{
    '../utils/scheduleDraft':draftUtils,
    '../utils/scheduleConflicts':conflicts,
    './roomStore': {readLocalRooms:async()=>rooms},
    '../../../packages/api-client':{DeviceRequestError:class extends Error {}},
    '@react-native-async-storage/async-storage':{__esModule:true,default:{
      getItem:async key=>storage.get(key), setItem:async(key,value)=>storage.set(key,value),
    }},
    './secureDevice':{secureDevice:target=>({
      newCommandId:async()=> 'command',
      client:{
        getScheduleInventory:async()=>({
          utc:Math.floor(Date.now()/1000), entries:[...entries.get(target)].map(([id,value])=>({id,...value})),
        }),
        syncSchedule:async(id,_command,definition)=>{
          operations.push([target,id,definition?'install':'remove']);
          if (!definition && blockDelete) throw new Error('connection lost during cleanup');
          if (definition) entries.get(target).set(id,definition);
          else entries.get(target).delete(id);
        },
      },
    })},
  });
  const draft=(id,targetIds,minute=420,targetType='Rooms')=>({...draftUtils.newScheduleDraft(),id,name:id,targetType,targetIds,
    on:{enabled:true,minute,fade:false,seconds:600},off:{enabled:false,minute:0,fade:false,seconds:600}});
  return {open,draft,devices,entries,operations, all:new Set(entries.keys()),
    changeRooms:(store,next)=>store.changeRoomMembership(rooms,next,async()=>{rooms=next;},devices),
    blockDelete:value=>{blockDelete=value;}};
}

test('room move survives restart, waits for confirmed old removal, and preserves the individual schedule ID',async()=>{
  const f=roomFixture();
  let store=f.open();
  await store.changeScheduleDraft('solo',f.draft('solo',['lamp'],500,'Lights'));
  await store.changeScheduleDraft('first',f.draft('first',['room-1']),false,f.devices);
  await store.changeScheduleDraft('second',f.draft('second',['room-2']),false,f.devices);
  await store.syncSchedules(f.all);
  assert.deepEqual([...f.entries.get('lamp').keys()],['solo','room-first']);
  f.operations.length=0;
  await f.changeRooms(store,[{id:'room-1',members:[]},{id:'room-2',members:['strip','lamp']}]);
  store=f.open();
  f.blockDelete(true);
  await store.syncSchedules(f.all);
  assert.deepEqual(f.operations,[['lamp','room-first','remove']]);
  assert.equal((await store.loadScheduleDeliveries()).length,2);
  f.blockDelete(false);
  await f.open().syncSchedules(f.all);
  assert.deepEqual(f.operations.slice(1),[['lamp','room-first','remove'],['lamp','room-second','install']]);
  assert.deepEqual([...f.entries.get('lamp').keys()],['solo','room-second']);
});

test('offline room deletion keeps a tombstone, keeps other targets, and disables the last target',async()=>{
  const f=roomFixture();
  let store=f.open();
  await store.changeScheduleDraft('multi',f.draft('multi',['room-1','room-2']),false,f.devices);
  await store.syncSchedules(f.all);
  await f.changeRooms(store,[{id:'room-2',members:['strip']}]);
  store=f.open();
  await store.syncSchedules(new Set(['strip']));
  assert.equal(f.entries.get('lamp').has('room-multi'),true);
  assert.deepEqual((await store.loadScheduleDrafts())[0].targetIds,['room-2']);
  assert.equal((await store.loadScheduleDeliveries())[0].definition,null);
  await f.changeRooms(store,[]);
  await f.open().syncSchedules(f.all);
  const [draft]=await store.loadScheduleDrafts();
  assert.deepEqual([draft.enabled,draft.targetIds],[false,[]]);
  assert.ok([...f.entries.values()].every(entries=>entries.size===0));
});

test('room preflight blocks an existing ESP32 schedule across the weekly boundary and blocks unchecked offline additions',async()=>{
  const f=roomFixture();
  const store=f.open();
  f.entries.get('strip').set('esp-only',{
    enabled:true, days:64, on:{minute:1439,fadeSeconds:300}, off:{minute:-1,fadeSeconds:0},
  });
  const candidate={...f.draft('morning',['room-1'],0),days:1};
  await store.changeScheduleDraft('morning',candidate,false,f.devices);
  const next=[{id:'room-1',members:['lamp','strip']},{id:'room-2',members:[]}];
  await assert.rejects(f.changeRooms(store,next),/Strip.*Mon 12:00 AM.*esp-only.*Sun 11:59 PM/);
  f.devices[1].status='offline';
  await assert.rejects(f.changeRooms(store,next),/Strip is offline/);
  assert.deepEqual((await store.loadScheduleDeliveries()).map(item=>item.target),['lamp']);
});

test('a removed member never receives an install queued before the membership changed',async()=>{
  const f=roomFixture();
  let store=f.open();
  await store.changeScheduleDraft('queued',f.draft('queued',['room-1']),false,f.devices);
  await f.changeRooms(store,[{id:'room-1',members:[]},{id:'room-2',members:['strip']}]);
  store=f.open();
  await store.syncSchedules(f.all);
  assert.deepEqual(f.operations,[['lamp','room-queued','remove']]);
  assert.deepEqual(await store.loadScheduleDeliveries(),[]);
});

test('disabled schedules still consume physical slots during room preflight',async()=>{
  const f=roomFixture();
  const store=f.open();
  for (let i=0;i<8;i++) {
    f.entries.get('lamp').set('saved-'+i,{enabled:false,days:1,on:{minute:420,fadeSeconds:0},off:{minute:-1,fadeSeconds:0}});
  }
  await assert.rejects(store.changeScheduleDraft('room-plan',f.draft('room-plan',['room-1']),false,f.devices),/Pendant.*eight schedule slots/);
  assert.deepEqual(await store.loadScheduleDrafts(),[]);
  assert.deepEqual(f.operations,[]);
});
