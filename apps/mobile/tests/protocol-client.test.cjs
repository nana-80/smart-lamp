const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('../../packages/api-client/index.ts','utf8');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const loaded = {exports:{}};
new Function('require','module','exports',code)(require,loaded,loaded.exports);
const {DeviceClient} = loaded.exports;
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
test('propagates transport failures',async()=>{
  const client=new DeviceClient({request:async()=>{throw new Error('offline');}});
  await assert.rejects(client.getState(),/offline/);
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
