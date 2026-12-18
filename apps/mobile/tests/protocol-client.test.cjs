const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('../../packages/api-client/index.ts','utf8');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const loaded = {exports:{}};
new Function('require','module','exports',code)(require,loaded,loaded.exports);
const {DeviceClient,DeviceRequestError} = loaded.exports;
const state = {power:true,brightness:0,color:{r:255,g:0,b:1},effect:{name:'static',periodMs:2000},revision:1,bootId:'boot-1'};
const id = '550e8400-e29b-41d4-a716-446655440000';
test('accepts authoritative response and zero brightness',async()=>{
  const requests=[]; const client=new DeviceClient({request:async(...args)=>{requests.push(args); return state;}});
  assert.deepEqual(await client.updateState(id,{brightness:0}),state);
  assert.equal(requests[0][0],'PATCH'); assert.equal(requests[0][2].commandId,id);
});
test('rejects invalid commands before any transport call',async()=>{
  let calls=0; const client=new DeviceClient({request:async()=>{calls++; return state;}});
  for (const patch of [{},{brightness:101},{color:{r:256,g:0,b:0}},{effect:{name:'pulse',periodMs:999}},{unknown:true}]) await assert.rejects(client.updateState(id,patch));
  await assert.rejects(client.updateState('bad-id',{power:true})); assert.equal(calls,0);
});
test('rejects malformed responses rather than inventing a state',async()=>{
  const client=new DeviceClient({request:async()=>({power:true,brightness:50})});
  await assert.rejects(client.getState(),/Invalid device state/);
  await assert.rejects(client.updateState(id,{power:true}),/Invalid device state/);
});
test('guarded state writes carry the expected boot and revision with the partial patch',async()=>{
  const requests=[];
  const client=new DeviceClient({request:async(...args)=>{requests.push(args);return state;}});
  await client.updateState(id,{brightness:40},{bootId:state.bootId,revision:1});
  assert.deepEqual(requests[0],['PATCH','/v1/state',
    {commandId:id,body:{brightness:40,expected:{bootId:'boot-1',revision:1}}}]);
  await assert.rejects(client.updateState(id,{brightness:40},{bootId:'',revision:1}),/Invalid state precondition/);
  assert.equal(requests.length,1);
});
test('propagates transport failures',async()=>{
  const client=new DeviceClient({request:async()=>{throw new Error('offline');}});
  await assert.rejects(client.getState(),/offline/);
});
test('schedule sync verifies saved data over authenticated readback',async()=>{
  const calls=[];
  const schedule={enabled:true,warm:true,days:1,on:{minute:420,fadeSeconds:30},
    off:{minute:-1,fadeSeconds:0},offsets:[[1704067200,0]],validUntil:1800000000};
  let stored={...schedule,days:2};
  const client=new DeviceClient({request:async(...args)=>{
    calls.push(args);
    return args[0]==='GET'?stored:undefined;
  }});
  await assert.rejects(client.syncSchedule('morning',id,schedule),/did not confirm/);
  stored=schedule;
  await client.syncSchedule('morning',id,schedule);
  await client.syncSchedule('morning',id,null);
  await assert.rejects(client.syncSchedule('../morning',id,schedule),/Invalid schedule identity/);
  assert.deepEqual(calls.map(call=>call[0]),['PUT','GET','PUT','GET','DELETE']);
  assert.deepEqual(calls[4],['DELETE','/v1/schedules/morning',{commandId:id}]);
});
test('room reconciliation reads the authenticated inventory and confirms derived schedule removal',async()=>{
  const calls=[];
  const entry={id:'room-morning',enabled:false,days:1,on:{minute:420,fadeSeconds:30},off:{minute:-1,fadeSeconds:0}};
  const inventory={utc:1800000000,entries:[entry]};
  let keepEntry=true;
  const client=new DeviceClient({request:async(method,path)=>{
    calls.push([method,path]);
    if (path.endsWith('__inventory')) return inventory;
    if (method==='DELETE') return undefined;
    if (keepEntry) return entry;
    throw new DeviceRequestError(404,'missing_schedule');
  }});
  assert.deepEqual(await client.getScheduleInventory(),inventory);
  await assert.rejects(client.syncSchedule(entry.id,id,null,true),/still reports/);
  keepEntry=false;
  await client.syncSchedule(entry.id,id,null,true);
  assert.deepEqual(calls.map(([method])=>method),['GET','DELETE','GET','DELETE','GET']);
  inventory.entries.push(entry);
  await assert.rejects(client.getScheduleInventory(),/Invalid light schedule inventory/);
  await assert.rejects(client.syncSchedule('__inventory',id,null),/Invalid schedule identity/);
});
test('scene operations use the device routes and validate returned data',async()=>{
  const calls=[]; const scene={id:'relax',name:'Relax',power:true,brightness:35,color:{r:255,g:80,b:3},effect:{name:'static',periodMs:2000}};
  const client=new DeviceClient({request:async(...args)=>{calls.push(args); if(args[0]==='GET') return {scenes:[scene]}; if(args[1].endsWith('/apply')) return state; if(args[0]==='DELETE') return undefined; return scene;}});
  assert.deepEqual(await client.listScenes(),[scene]);
  assert.deepEqual(await client.saveScene(id,scene),scene);
  await client.saveScene(id,scene,true); await client.applyScene(id,'relax'); await client.deleteScene(id,'relax');
  assert.deepEqual(calls.map(c=>[c[0],c[1]]),[['GET','/v1/scenes'],['POST','/v1/scenes'],['PUT','/v1/scenes/relax'],['POST','/v1/scenes/relax/apply'],['DELETE','/v1/scenes/relax']]);
});
test('scene validation rejects malformed data before transport',async()=>{
  let calls=0; const client=new DeviceClient({request:async()=>{calls++;}});
  const scene={id:'relax',name:'😀'.repeat(17),power:true,brightness:35,color:{r:1,g:2,b:3},effect:{name:'static',periodMs:2000}};
  await assert.rejects(client.saveScene(id,scene)); await assert.rejects(client.applyScene(id,'../state')); await assert.rejects(client.deleteScene('bad','relax')); assert.equal(calls,0);
  const malformed=new DeviceClient({request:async()=>({scenes:[{id:'relax'}]})});
  await assert.rejects(malformed.listScenes(),/Invalid scene list/);
});


test('device settings use authenticated routes and require a valid response',async()=>{
 const settings={powerOn:'restore',transitionMs:650};
 const info={id:'euphoria-123456abcdef',name:'Euphoria Lamp',productType:'lamp',model:'ESP32',firmwareVersion:'0.4.0',protocolVersion:'1',bootId:'boot-1',capabilities:['settings'],settings,network:{ssid:'Home',ipAddress:'192.168.1.5',trialId:null}};
 const calls=[];
 const client=new DeviceClient({request:async(...args)=>{calls.push(args);return args[0]==='GET' ? info : settings;}});
 assert.deepEqual(await client.getDevice(),info);
 assert.deepEqual(await client.updateDeviceSettings(id,settings),settings);
 assert.deepEqual(calls[1],['PUT','/v1/device/settings',{commandId:id,body:settings}]);
 await assert.rejects(client.updateDeviceSettings(id,{...settings,transitionMs:3001}),/Invalid device settings/);
 assert.equal(calls.length,2);
});

test('Wi-Fi and reset reject missing or mismatched acknowledgements',async()=>{
 const calls=[];
 const client=new DeviceClient({request:async(...args)=>{
   calls.push(args);
   const status=args[1].endsWith('/confirm') ? 'wifi-committed' : 'accepted';
   return {commandId:id,status};
 }});
 await assert.rejects(client.beginWifiChange(id,{ssid:'WiFi',password:'short'}),/password length/);
 assert.equal(calls.length,0);
 await client.beginWifiChange(id,{ssid:'WiFi',password:'test-password'});
 await client.confirmWifiChange(id,id);
 assert.deepEqual(calls[1],['POST','/v1/device/wifi/confirm',{commandId:id,body:{trialId:id}}]);
 await assert.rejects(client.factoryResetDevice(id),/confirmation/);
 const wrong=new DeviceClient({request:async()=>({commandId:'wrong',status:'accepted'})});
 await assert.rejects(wrong.restartDevice(id),/confirmation/);
});

const stripInfo = {id:'euphoria-123456abcdef',name:'Strip',productType:'strip',model:'ESP32',
 firmwareVersion:'test',protocolVersion:'1',bootId:'boot',capabilities:['strip-count-v1'],
 settings:{powerOn:'off',transitionMs:650},network:{ssid:'Home',ipAddress:'192.168.1.5',trialId:null},
 strip:{min:1,max:120,count:0,restartRequired:false}};
test('strip count requires confirmed identity, supported range, ACK and fresh readback',async()=>{
 const calls=[];
 let count=0;
 const client=new DeviceClient({request:async(method,path,options)=>{
   calls.push([method,path,options]);
   if(method==='GET') return {...stripInfo,strip:{...stripInfo.strip,count}};
   count=options.body.ledCount;
   return {ledCount:count,restartRequired:false};
 }});
 for(const bad of [0,121,1.5,'2']) await assert.rejects(client.configureStrip(stripInfo.id,id,bad));
 await assert.rejects(client.configureStrip('euphoria-000000000000',id,5));
 assert.ok(calls.every(([method])=>method==='GET'));
 calls.length=0;
 assert.equal((await client.configureStrip(stripInfo.id,id,60)).strip.count,60);
 assert.deepEqual(calls.map(c=>c[0]),['GET','PUT','GET']);
 assert.deepEqual(calls[1],['PUT','/v1/device/settings',{commandId:id,body:{ledCount:60}}]);
 await client.configureStrip(stripInfo.id,id,60);
 assert.equal(calls.length,4);
});
test('lamp, unsupported profile, malformed bounds and stale strip readback cannot confirm setup',async()=>{
 for(const info of [{...stripInfo,productType:'lamp',strip:undefined,capabilities:[]},
  {...stripInfo,strip:undefined,capabilities:[]},{...stripInfo,strip:{...stripInfo.strip,min:0}},
  {...stripInfo,strip:{...stripInfo.strip,count:121}},stripInfo]){
   let writes=0;
   const client=new DeviceClient({request:async method=>{
     if(method==='GET') return info;
     writes++;return {ledCount:10,restartRequired:false};
   }});
   await assert.rejects(client.configureStrip(stripInfo.id,id,10));
   assert.equal(writes,info===stripInfo?1:0);
 }
});
test('retry after a lost acknowledgement reconciles without rewriting flash',async()=>{
 let count=0,writes=0;
 const client=new DeviceClient({request:async method=>{
   if(method==='GET') return {...stripInfo,strip:{...stripInfo.strip,count}};
   writes++; count=25; throw new Error('Disconnected');
 }});
 await assert.rejects(client.configureStrip(stripInfo.id,id,25));
 assert.equal((await client.configureStrip(stripInfo.id,id,25)).strip.count,25);
 assert.equal(writes,1);
});

test('spatial effects use the authenticated catalogue and state contract',async()=>{
 const commands=[];
 const next={...state,effect:{name:'rainbow',periodMs:5300}};
 const client=new DeviceClient({request:async(...args)=>{
   commands.push(args);
   return args[1]==='/v1/effects' ? {effects:['static','pulse','rainbow']} : next;
 }});
 assert.deepEqual(await client.getEffects(),['static','pulse','rainbow']);
 assert.equal((await client.updateState(id,{effect:next.effect})).effect.name,'rainbow');
 assert.deepEqual(commands[1],['PATCH','/v1/state',{commandId:id,body:{effect:next.effect}}]);
 for(const effect of [{name:'wipe',periodMs:999},{name:'unknown',periodMs:2000}])
   await assert.rejects(client.updateState(id,{effect}));
 assert.equal(commands.length,2);
});
