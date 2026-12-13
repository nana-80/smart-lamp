const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source=fs.readFileSync('services/bleProvisioning.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
function load({platform='android',grant=true,native,legacy,events}={}) {
  const permissions={BLUETOOTH_SCAN:'scan',BLUETOOTH_CONNECT:'connect',ACCESS_FINE_LOCATION:'location'};
  const mock={DeviceEventEmitter:events,Platform:{OS:platform,Version:35},NativeModules:{...(native?{EuphoriaProvisioningV2:native}:{}),...(legacy?{EuphoriaProvisioning:legacy}:{})},
    PermissionsAndroid:{PERMISSIONS:permissions,RESULTS:{GRANTED:'granted'},requestMultiple:async list=>Object.fromEntries(list.map(p=>[p,grant?'granted':'denied']))}};
  const loaded={exports:{}}; new Function('require','module','exports',code)(name=>{if(name==='react-native') return mock; throw Error(name);},loaded,loaded.exports);
  return loaded.exports.bleProvisioning;
}
test('denied permission prevents Bluetooth scan',async()=>{
  let calls=0; const service=load({grant:false,native:{scan:async()=>{calls++; return [];}}});
  await assert.rejects(service.scan(),/permission/i); assert.equal(calls,0);
});
test('missing native module rejects rather than faking discovery',async()=>{
  const service=load(); await assert.rejects(service.scan(),/secure light setup.*not available/);
});
test('provisioning passes the ESP32 confirmation through unchanged',async()=>{
  const calls=[]; const service=load({native:{provision:async(...args)=>{calls.push(args); return 'euphoria-123456abcdef.local';}}});
  assert.equal(await service.provision('test-network','test-password'),'euphoria-123456abcdef.local');
  assert.deepEqual(calls,[['test-network','test-password']]);
});

test('does not fall back to the legacy provisioning module',()=>{
  let calls=0; const service=load({legacy:{connect:async()=>{calls++; return true;}}});
  assert.throws(()=>service.connect('00:11:22:33:44:55'),/secure light setup.*not available/i);
  assert.equal(calls,0);
});

test('reports only milestones for the active Wi-Fi attempt and removes the listener on failure',async()=>{
  let listener;
  let removed=false;
  const phases=[];
  const events={addListener:(name, callback)=>{
    assert.equal(name,'EuphoriaWifiProvisioningProgress');
    listener=callback;
    return {remove:()=>{removed=true;}};
  }};
  const native={provisionWithProgress:async (_ssid,_password,attempt)=>{
    listener({attempt:'other',phase:'confirming'});
    listener({attempt,phase:'joining'});
    listener({attempt,phase:'confirming'});
    listener({attempt,phase:'checking-local'});
    listener({attempt,phase:'unknown'});
    throw new Error('No confirmation');
  }};
  const service=load({native,events});
  await assert.rejects(service.provision('test-network','test-password',phase=>phases.push(phase)),/No confirmation/);
  assert.deepEqual(phases,['joining','confirming','checking-local']);
  assert.equal(removed,true);
});

test('installed builds without milestone support report the combined wait and still provision',async()=>{
  const phases=[];
  const service=load({native:{provision:async()=> 'euphoria-123456abcdef.local'}});
  assert.equal(await service.provision('test-network','test-password',phase=>phases.push(phase)),'euphoria-123456abcdef.local');
  assert.deepEqual(phases,['waiting-for-confirmation']);
});
