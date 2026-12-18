const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function load(path, imports = {}, now = Date, later = setTimeout) {
  const js = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true},
  }).outputText;
  const module = {exports: {}};
  new Function('require', 'module', 'exports', 'Date', 'setTimeout', js)(name => {
    assert.ok(Object.hasOwn(imports, name), 'Unexpected dependency ' + name);
    return imports[name];
  }, module, module.exports, now, later);
  return module.exports;
}

const {DeviceClient} = load('../../packages/api-client/index.ts');
const lamp = 'euphoria-123456abcdef';
const strip = 'euphoria-654321fedcba';
const trial = '550e8400-e29b-41d4-a716-446655440000';
const confirmation = '550e8400-e29b-41d4-a716-446655440001';

function info(id = lamp, bootId = 'boot-1', ssid = 'Original', trialId = null) {
  return {
    id, bootId, name: 'Registered light', productType: 'lamp', model: 'ESP32', firmwareVersion: '0.4.0',
    protocolVersion: '1', capabilities: ['settings','restart','wifi-change','factory-reset'],
    settings: {powerOn:'off',transitionMs:650}, network:{ssid,ipAddress:'192.0.2.5',trialId},
  };
}

function setup(request, extras = {}) {
  let now = 0;
  const requests = [];
  const ids = [trial, confirmation];
  const secureDevice = id => ({
    newCommandId: async () => ids.shift(),
    client: new DeviceClient({request: async (method, path, options) => {
      const current = {id, method, path, options};
      requests.push(current);
      return request(current);
    }}),
  });
  const tools = load('services/deviceManagement.ts', {
    './secureDevice': {secureDevice, forgetDevice: extras.forget},
    '@react-native-async-storage/async-storage': {__esModule:true,default:extras.disk},
    './sceneDrafts': {sceneDrafts:extras.drafts},
    './scheduleDrafts': {detachScheduleDevice:extras.detachSchedule ?? (async()=>{})},
  }, {now:() => now}, (fn, ms) => { now += ms; queueMicrotask(fn); });
  return {tools, requests};
}

test('strip control retries the same light when HTTPS is slow to start', async () => {
  let attempts = 0;
  const {tools, requests} = setup(() => {
    if (++attempts === 1) throw new Error('Still restarting');
    return {power:false,brightness:50,color:{r:255,g:255,b:255},effect:{name:'static',periodMs:2000},revision:1,bootId:'ready'};
  });
  await tools.confirmStripControl(strip, () => true);
  assert.deepEqual(requests.map(({id,path}) => [id,path]),
    [[strip,'/v1/state'],[strip,'/v1/state']]);
  await tools.confirmStripControl(strip, () => false);
  assert.equal(requests.length, 2);
});

test('Wi-Fi commit waits for the selected device, target network and exact trial ID', async () => {
  const responses = [info(strip,'boot-1','New',trial), info(lamp,'boot-1','New',confirmation),
    info(lamp,'boot-1','Original',trial),info(lamp,'boot-1','New',trial),info(lamp,'boot-1','New')];
  let confirmAttempts = 0;
  const {tools, requests} = setup(({path,options}) => {
    if (path === '/v1/device/wifi') return {commandId:trial,status:'accepted'};
    if (path === '/v1/device') return responses.shift();
    assert.equal(path,'/v1/device/wifi/confirm');
    assert.deepEqual(options,{commandId:confirmation,body:{trialId:trial}});
    if (confirmAttempts++ === 0) throw new Error('Acknowledgement lost');
    return {commandId:confirmation,status:'wifi-committed'};
  });
  const result = await tools.changeDeviceWifi(lamp,{ssid:'New',password:'test-password'},()=>{},()=>true);
  assert.equal(result.network.ssid,'New');
  assert.equal(result.network.trialId,null);
  assert.equal(requests.findIndex(item=>item.path.endsWith('/confirm')),5);
  assert.equal(confirmAttempts,2);
});

test('unverified Wi-Fi changes and cancelled trials never send a confirmation', async () => {
  for (const cancelled of [false,true]) {
    let active=true;
    const {tools, requests} = setup(({path}) => {
      if (path === '/v1/device/wifi') return {commandId:trial,status:'accepted'};
      if (cancelled) active=false;
      return info();
    });
    const change=tools.changeDeviceWifi(lamp,{ssid:'New',password:'test-password'},()=>{},()=>active);
    if (cancelled) assert.equal(await change,null);
    else await assert.rejects(change,/return to its previous network/);
    assert.ok(requests.every(entry=>!entry.path.endsWith('/confirm')));
  }
});

test('restart accepts only a new boot ID from the same device', async () => {
  const snapshots=[info(),info(strip,'boot-2'),info(lamp,'boot-2')];
  const {tools,requests}=setup(({path}) => path==='/v1/device/restart' ? {commandId:trial,status:'accepted'} : snapshots.shift());
  assert.equal((await tools.restartAndConfirm(lamp,'boot-1',()=>{},()=>true)).bootId,'boot-2');
  assert.equal(requests.length,4);
  const unchanged=setup(({path}) => path==='/v1/device/restart' ? {commandId:trial,status:'accepted'} : info());
  await assert.rejects(unchanged.tools.restartAndConfirm(lamp,'boot-1',()=>{},()=>true),/not confirmed/);
});

test('factory reset deletes local data only after the exact reset acknowledgement', async () => {
  const removed=[];
  for (const status of ['accepted','reset-confirmed']) {
    const {tools}=setup(()=>({commandId:trial,status}));
    const run=tools.resetAndRemoveDevice(lamp,async id=>removed.push(id));
    if (status==='accepted') {
      await assert.rejects(run,/saved registration is still here/);
      assert.deepEqual(removed,[]);
    } else {
      await run;
      assert.deepEqual(removed,[lamp]);
    }
  }
});

test('local removal can resume after a vault failure and affects only the selected light', async () => {
  const values=new Map();
  const disk={getItem:async key=>values.get(key)??null,setItem:async (key,value)=>{values.set(key,value);},removeItem:async key=>{values.delete(key);}};
  const asyncStorage={__esModule:true,default:disk};
  const {DeviceRegistry}=load('services/deviceRegistry.ts',{
    'react-native-url-polyfill/auto':{},'@react-native-async-storage/async-storage':asyncStorage,
    './deviceIcons':load('services/deviceIcons.ts'),'../../../packages/api-client':load('../../packages/api-client/index.ts'),
  });
  const {SceneDraftStore}=load('services/sceneDrafts.ts',{'@react-native-async-storage/async-storage':asyncStorage});
  const registry=new DeviceRegistry(disk), drafts=new SceneDraftStore(disk);
  await registry.load();
  await registry.register({id:lamp,name:'Living room',productType:'lamp'});
  await registry.register({id:strip,name:'TV area',productType:'strip'});
  registry.setStatus(strip,'online');
  await drafts.save({id:'a',name:'A',color:'#000000',brightness:10,deviceId:lamp});
  await drafts.save({id:'b',name:'B',color:'#FFFFFF',brightness:20,deviceId:strip});
  await disk.setItem('pending-removal:'+lamp,'1');
  await disk.setItem('pending-light:'+strip,'strip');
  const vault=new Set([lamp,strip]), streams=new Set([lamp,strip]);
  let vaultFails=true;
  const {tools}=setup(()=>assert.fail('Offline removal should not contact the ESP32'),{disk,drafts,forget:async id=>{
    if (vaultFails) throw new Error('vault unavailable');
    vault.delete(id); streams.delete(id);
  }});
  await assert.rejects(tools.completeLocalRemoval(lamp,registry),/vault unavailable/);
  assert.equal(await disk.getItem('pending-removal:'+lamp),'1');
  assert.equal(registry.list().length,2);
  vaultFails=false;
  await tools.completeLocalRemoval(lamp,registry);
  const reopened=new DeviceRegistry(disk);
  await reopened.load();
  assert.deepEqual(reopened.list().map(item=>item.id),[strip]);
  assert.equal(registry.list()[0].status,'online');
  assert.deepEqual([...vault],[strip]);
  assert.deepEqual([...streams],[strip]);
  assert.deepEqual((await drafts.list()).map(item=>[item.id,item.deviceId]),[['a',undefined],['b',strip]]);
  assert.equal(await disk.getItem('pending-removal:'+lamp),null);
  assert.equal(await disk.getItem('pending-light:'+strip),'strip');
});
