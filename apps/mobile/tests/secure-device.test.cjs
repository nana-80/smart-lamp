const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const path=require('node:path');
function compile(file,dependencies) {
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  const result={exports:{}}; new Function('require','module','exports',js)(name=>{if(name in dependencies)return dependencies[name];throw Error(name);},result,result.exports); return result.exports;
}
const api=compile(path.join('..','..','packages','api-client','index.ts'),{});
function load(native) {
  let listener;
  const rn={Platform:{OS:'android'},NativeModules:{EuphoriaSecureControl:native},NativeEventEmitter:class {addListener(_,fn){listener=fn;return {remove(){listener=undefined;}};}}};
  const exports=compile('services/secureDevice.ts',{'react-native':rn,'../../../packages/api-client':api});
  return {device:exports.secureDevice,emit:event=>listener?.(event)};
}
const state={power:true,brightness:40,color:{r:1,g:2,b:3},effect:{name:'static',periodMs:1000},revision:1,bootId:'boot'};
test('secure control sends validated requests through native transport',async()=>{
  const requests=[]; const native={newCommandId:async()=>'123e4567-e89b-42d3-a456-426614174000',request:async(...args)=>{requests.push(args);return {status:200,body:JSON.stringify(state)};}};
  const {device}=load(native); const control=device('euphoria-123456abcdef');
  assert.deepEqual(await control.client.getState(),state); await control.update({brightness:40});
  assert.equal(requests[0][0],'euphoria-123456abcdef.local'); assert.equal(requests[1][1],'PATCH');
  assert.throws(()=>device('foreign-host'));
});
test('stream forwards only valid device messages and reports disconnects',async()=>{
  let closed=0; const native={openStream:async()=>{},closeStream:async()=>{closed++;}}; const loaded=load(native), values=[]; let disconnected=0;
  const close=await loaded.device('euphoria-123456abcdef').subscribe(value=>values.push(value),()=>disconnected++);
  loaded.emit({host:'euphoria-123456abcdef.local',kind:'message',payload:JSON.stringify({type:'state',state})});
  loaded.emit({host:'euphoria-123456abcdef.local',kind:'message',payload:'invalid'});
  assert.deepEqual(values,[state]); assert.equal(disconnected,1); close(); assert.equal(closed,1);
});
test('scene operations use authenticated device routes and generated command IDs',async()=>{
  const calls=[]; const scene={id:'evening',name:'Evening',power:true,brightness:40,color:{r:1,g:2,b:3},effect:{name:'static',periodMs:1000}};
  const native={newCommandId:async()=>'123e4567-e89b-42d3-a456-426614174000',request:async(...args)=>{calls.push(args); const path=args[2],method=args[1]; return {status:method==='DELETE'?204:200,body:method==='DELETE'?'':JSON.stringify(path.endsWith('/apply')?state:scene)};}};
  const device=load(native).device('euphoria-123456abcdef');
  await device.saveScene(scene); await device.saveScene(scene,true); await device.applyScene(scene.id); await device.deleteScene(scene.id);
  assert.deepEqual(calls.map(x=>[x[1],x[2]]),[['POST','/v1/scenes'],['PUT','/v1/scenes/evening'],['POST','/v1/scenes/evening/apply'],['DELETE','/v1/scenes/evening']]);
  assert.ok(calls.every(x=>x[3]==='123e4567-e89b-42d3-a456-426614174000'));
});
