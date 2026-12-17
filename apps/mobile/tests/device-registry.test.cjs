const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function compile(path, imports) {
  const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
  const m={exports:{}}; new Function('require','module','exports',code)((name)=>{ if (!(name in imports)) throw new Error('Unexpected import: '+name); return imports[name]; },m,m.exports); return m.exports;
}
const client=compile('../../packages/api-client/index.ts',{});
const {DeviceRegistry}=compile('services/deviceRegistry.ts',{'react-native-url-polyfill/auto':{},'@react-native-async-storage/async-storage':{__esModule:true,default:{}},'../../../packages/api-client':client,'./deviceIcons':compile('services/deviceIcons.ts',{})});
function store() { let value=null; let fail=false; return {getItem:async()=>value,setItem:async(_k,v)=>{if(fail)throw new Error('storage failed');value=v;},fail:(v)=>{fail=v;},seed:(v)=>{value=v;}}; }
const device={id:'unit-1',name:'Desk',productType:'lamp',endpoint:'https://lamp.local'};
const state=(revision,bootId='boot-a')=>({power:true,brightness:40,color:{r:1,g:2,b:3},effect:{name:'static',periodMs:2000},revision,bootId});
test('registered device survives restart and remains visible offline',async()=>{
 const disk=store(), first=new DeviceRegistry(disk); await first.load(); await first.register(device); first.setStatus(device.id,'online'); await first.observe(device.id,state(2));
 const second=new DeviceRegistry(disk); await second.load(); assert.equal(second.list()[0].status,'unavailable'); assert.equal(second.list()[0].stateIsStale,true); assert.equal(second.list()[0].lastKnownState.revision,2);
 second.setStatus(device.id,'online'); assert.equal(second.list()[0].stateIsStale,true); await second.observe(device.id,state(2)); assert.equal(second.list()[0].stateIsStale,false);
});
test('losing and restoring a connection keeps each saved light in the registry',async()=>{
 const r=new DeviceRegistry(store()); await r.load(); await r.register(device); await r.register({...device,id:'unit-2'});
 r.setStatus(device.id,'online'); r.setStatus('unit-2','online'); await r.observe(device.id,state(1));
 r.setStatus(device.id,'unavailable');
 assert.deepEqual(r.list().map(({id,status})=>[id,status]),[['unit-1','unavailable'],['unit-2','online']]);
 r.setStatus(device.id,'online');
 assert.equal(r.list().length,2);
});
test('rejects stale revisions and unexpected boot changes until explicit resync',async()=>{
 const r=new DeviceRegistry(store()); await r.load(); await r.register(device); r.setStatus(device.id,'online'); assert.equal(await r.observe(device.id,state(5)),true);
 assert.equal(await r.observe(device.id,state(4)),false); assert.equal(await r.observe(device.id,state(1,'boot-b')),false); assert.equal(r.list()[0].lastKnownState.revision,5); assert.equal(r.list()[0].stateIsStale,true);
 assert.equal(await r.observe(device.id,state(1,'boot-b'),true),true); assert.equal(r.list()[0].lastKnownState.bootId,'boot-b');
});
test('registration, endpoint updates and removal do not invent or lose devices',async()=>{
 const r=new DeviceRegistry(store()); await r.load(); await r.register(device); await assert.rejects(r.register(device)); await assert.rejects(r.updateEndpoint('unknown','https://lamp.local')); await assert.rejects(r.updateEndpoint(device.id,'http://lamp.local'));
 await r.updateEndpoint(device.id,'https://new.local'); r.setStatus(device.id,'unavailable'); assert.equal(r.list()[0].endpoint,'https://new.local'); await r.remove(device.id); assert.equal(r.list().length,0);
});
test('failed persistence leaves previous in-memory state intact',async()=>{
 const disk=store(), r=new DeviceRegistry(disk); await r.load(); await r.register(device); disk.fail(true); await assert.rejects(r.remove(device.id)); assert.equal(r.list().length,1); disk.fail(false); await r.remove(device.id); assert.equal(r.list().length,0);
});
test('corrupt registry is rejected rather than silently erased',async()=>{
 const disk=store(); disk.seed('{invalid'); const r=new DeviceRegistry(disk); await assert.rejects(r.load()); assert.throws(()=>r.list(),/Load registry first/);
});

test('a failed reload disables writes rather than replacing corrupted storage',async()=>{
 const disk=store(), r=new DeviceRegistry(disk); await r.load(); await r.register(device); disk.seed('{broken'); await assert.rejects(r.load()); await assert.rejects(r.remove(device.id),/Load registry first/);
});

test('older and unknown icons fall back without losing registered lights',async()=>{
 const disk=store(); disk.seed(JSON.stringify([device,{...device,id:'strip-1',productType:'strip',icon:'legacy-icon'}]));
 const registry=new DeviceRegistry(disk); await registry.load();
 assert.deepEqual(registry.list().map(({id,icon})=>[id,icon]),[['unit-1','sofa'],['strip-1','sofa']]);
});

test('personalisation saves name and icon together for only the selected light',async()=>{
 const disk=store(), registry=new DeviceRegistry(disk); await registry.load();
 await registry.register(device); await registry.register({...device,id:'strip-1',productType:'strip'});
 disk.fail(true);
 await assert.rejects(registry.personalise('strip-1',{name:'TV area',icon:'tv'}));
 assert.equal(registry.list()[1].name,device.name);
 assert.equal(registry.list()[1].icon,'sofa');
 disk.fail(false);
 await assert.rejects(registry.personalise('missing',{name:'Desk'}),/Unknown device/);
 await assert.rejects(registry.personalise('strip-1',{icon:'not-a-location'}),/Invalid device icon/);
 await registry.personalise('strip-1',{name:' TV area ',icon:'tv'});
 const reopened=new DeviceRegistry(disk); await reopened.load();
 assert.deepEqual(reopened.list().map(({id,name,icon})=>[id,name,icon]),[['unit-1','Desk','sofa'],['strip-1','TV area','tv']]);
});

test('verified re-enrollment corrects the product without losing the name or touching another light',async()=>{
 const disk=store(),r=new DeviceRegistry(disk);
 await r.load(); await r.register({...device,productType:'lamp',name:'Desk'});
 await r.register({...device,id:'other',productType:'lamp'});
 await r.observe(device.id,state(3));
 const strip={...device,productType:'strip',name:'Euphoria Strip'};
 await r.registerVerified(strip); await r.registerVerified(strip);
 const restored=new DeviceRegistry(disk); await restored.load();
 const saved=restored.list().find(d=>d.id===device.id);
 assert.equal(saved.productType,'strip'); assert.equal(saved.name,'Desk');
 assert.equal(saved.lastKnownState,undefined);
 assert.equal(restored.list().find(d=>d.id==='other').productType,'lamp');
});

test('lamp and strip effects stay isolated through concurrent updates and strip reboot',async()=>{
 const disk=store(), registry=new DeviceRegistry(disk);
 const strip={...device,id:'unit-2',productType:'strip',endpoint:'https://strip.local'};
 await registry.load();
 await Promise.all([registry.register(device),registry.register(strip)]);
 registry.setStatus(device.id,'online');
 registry.setStatus(strip.id,'online');
 const lampEffect={name:'candle',periodMs:8000};
 const stripEffect={name:'ocean-waves',periodMs:1700};
 await Promise.all([
   registry.observe(device.id,{...state(3),effect:lampEffect}),
   registry.observe(strip.id,{...state(11),effect:stripEffect}),
 ]);
 registry.setStatus(strip.id,'unavailable');
 assert.equal(registry.list().find(light=>light.id===device.id).status,'online');
 assert.equal(await registry.observe(strip.id,{...state(1,'strip-reboot'),effect:stripEffect}),false);
 assert.equal(await registry.observe(strip.id,{...state(1,'strip-reboot'),effect:stripEffect},true),true);
 const restored=new DeviceRegistry(disk);
 await restored.load();
 assert.deepEqual(restored.list().map(light=>light.lastKnownState.effect),[lampEffect,stripEffect]);
 assert.deepEqual(restored.list().map(light=>light.lastKnownState.bootId),['boot-a','strip-reboot']);
});
