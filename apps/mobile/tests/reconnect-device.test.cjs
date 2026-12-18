const test=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs'); const ts=require('typescript');
function compile(file,deps){const text=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;const out={exports:{}};new Function('require','module','exports',text)(name=>{if(name in deps)return deps[name];throw Error(name)},out,out.exports);return out.exports;}
const api=compile('../../packages/api-client/index.ts',{}); const stream=compile('../../packages/api-client/state-stream.ts',{'./index':api});
const {watchDevice}=compile('services/reconnectDevice.ts',{'../../../packages/api-client/state-stream':stream});
const state=(revision,bootId='boot')=>({power:true,brightness:50,color:{r:1,g:2,b:3},effect:{name:'static',periodMs:1000},revision,bootId});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('disconnect retries and reloads an authenticated snapshot before resuming',async()=>{
 let calls=0, disconnect, closeCount=0, timer, delays=[]; const seen=[],statuses=[];
 const control={client:{getState:async()=>state(++calls)},subscribe:async(_next,down)=>{disconnect=down;return ()=>closeCount++;}};
 const stop=watchDevice(control,{status:x=>statuses.push(x),snapshot:async(x)=>{seen.push(x)}},(fn,ms)=>{timer=fn;delays.push(ms);return 1},()=>{},()=>1);
 await flush(); assert.equal(calls,1); disconnect(); assert.equal(statuses.at(-1),'unavailable'); assert.equal(closeCount,1); assert.deepEqual(delays,[1000]);
 timer(); await flush(); assert.equal(calls,2); assert.equal(seen.at(-1).revision,2); assert.equal(statuses.at(-1),'online'); stop();
});
test('repeated connection failures back off and cancellation stops retries',async()=>{
 let calls=0,timer,delay=[]; const statuses=[]; const control={client:{getState:async()=>{calls++;throw Error('offline')}},subscribe:async()=>()=>{}};
 const stop=watchDevice(control,{status:x=>statuses.push(x),snapshot:async()=>{}},(fn,ms)=>{timer=fn;delay.push(ms);return 1},()=>{timer=null},()=>1);
 await flush(); timer(); await flush(); assert.deepEqual(delay,[1000,2000]); stop(); assert.equal(timer,null); assert.equal(statuses.at(-1),'unavailable'); assert.equal(calls,2);
});

test('does not report online until the authenticated stream opens',async()=>{
 let open; const events=[];
 const control={client:{getState:async()=>state(1)},subscribe:()=>new Promise(resolve=>{open=resolve})};
 const stop=watchDevice(control,{status:value=>events.push(value),snapshot:async()=>{}});
 await flush(); assert.deepEqual(events,['connecting']);
 open(()=>{}); await flush(); assert.equal(events.at(-1),'online'); stop();
});

test('marks the latest stream state fresh when it arrives before stream opening completes',async()=>{
 let open, receive; const events=[];
 const control={client:{getState:async()=>state(1)},subscribe:next=>{receive=next;return new Promise(resolve=>{open=resolve})}};
 const stop=watchDevice(control,{status:value=>events.push(['status',value]),snapshot:async(value,accept)=>events.push(['snapshot',value.revision,accept])});
 try {
  await flush(); receive(state(2)); await flush(); open(()=>{}); await flush();
  assert.deepEqual(events.at(-1),['snapshot',2,false]);
 } finally { stop(); }
});

test('briefly opened streams still back off on repeated disconnects',async()=>{
 let disconnect,timer; const delays=[];
 const control={client:{getState:async()=>state(1)},subscribe:async(_next,down)=>{disconnect=down;return ()=>{}}};
 const stop=watchDevice(control,{status:()=>{},snapshot:async()=>{}},(fn,ms)=>{timer=fn;delays.push(ms);return 1},()=>{},()=>0);
 await flush(); disconnect(); timer(); await flush(); disconnect();
 assert.deepEqual(delays,[800,1600]); stop();
});

test('one failed health probe does not disconnect, but two consecutive failures do',async()=>{
 const originalInterval=global.setInterval, originalClearInterval=global.clearInterval;
 let probe, calls=0, retryTimer; const statuses=[];
 global.setInterval=(fn,ms)=>{ assert.equal(ms,30000); probe=fn; return 1; };
 global.clearInterval=()=>{};
 try {
  const control={client:{getState:async()=>{if(++calls>1) throw Error('slow'); return state(1)}},subscribe:async()=>()=>{}};
  const stop=watchDevice(control,{status:value=>statuses.push(value),snapshot:async()=>{}},fn=>{retryTimer=fn;return 1},()=>{},()=>1);
  await flush(); probe(); await flush(); assert.equal(statuses.at(-1),'online');
  probe(); await flush(); assert.equal(statuses.at(-1),'unavailable'); assert.equal(typeof retryTimer,'function'); stop();
 } finally { global.setInterval=originalInterval; global.clearInterval=originalClearInterval; }
});

test('backgrounding preserves the stream and foregrounding retries a real disconnect',async()=>{
 const originalInterval=global.setInterval, originalClearInterval=global.clearInterval;
 let probe, rejectProbe, change, disconnected, retry, stop;
 let requests=0, closes=0, opened=0, active=true, listening=true;
 const statuses=[];
 global.setInterval=fn=>{probe=fn;return 1;};
 global.clearInterval=()=>{};
 try {
  const control={
   client:{getState:()=>++requests===2?new Promise((_,reject)=>{rejectProbe=reject;}):Promise.resolve(state(requests))},
   subscribe:async(_receive,down)=>{opened++;disconnected=down;return ()=>closes++;},
  };
  stop=watchDevice(control,{
   status:value=>statuses.push(value),snapshot:async()=>{},
   visibility:{isActive:()=>active,subscribe:listener=>{change=listener;return ()=>{listening=false;};}},
  },fn=>{retry=fn;return 1;},()=>{retry=undefined;});
  await flush();
  probe();
  active=false;change();
  rejectProbe(new Error('Suspended request'));
  await flush();
  probe();probe();
  assert.equal(requests,2);
  active=true;change();
  await flush();
  assert.equal(opened,1);
  assert.equal(closes,0);
  assert.equal(statuses.at(-1),'online');

  active=false;change();
  disconnected();
  assert.equal(typeof retry,'function');
  active=true;change();
  await flush();
  assert.equal(retry,undefined);
  assert.equal(opened,2);
  assert.equal(statuses.at(-1),'online');
 } finally { stop?.();global.setInterval=originalInterval;global.clearInterval=originalClearInterval; }
 assert.equal(listening,false);
});

test('foregrounding replaces a stalled background reconnect without accepting its late result',async()=>{
 let active=true,change,disconnect,resolveStalled,timer,subscriptions=0,calls=0;
 const statuses=[];
 const control={client:{getState:()=>{
   calls++;
   return calls===2?new Promise(resolve=>{resolveStalled=resolve}):Promise.resolve(state(calls));
 }},subscribe:async(_next,down)=>{subscriptions++;disconnect=down;return ()=>{}}};
 const stop=watchDevice(control,{status:value=>statuses.push(value),snapshot:async()=>{},
   visibility:{isActive:()=>active,subscribe:fn=>{change=fn;return ()=>{}}}},fn=>{timer=fn;return 1},()=>{timer=undefined});
 try {
  await flush();active=false;change();disconnect();timer();await flush();
  active=true;change();await flush();
  assert.equal(calls,3);assert.equal(subscriptions,2);assert.equal(statuses.at(-1),'online');
  resolveStalled(state(2));await flush();assert.equal(subscriptions,2);assert.equal(statuses.at(-1),'online');
 } finally {stop();}
});

test('a missing revision reloads authenticated state without closing the stream',async()=>{
 let receive, resolveSnapshot, closes=0, calls=0;
 const snapshots=[], statuses=[];
 const control={
  client:{getState:()=>++calls===1 ? Promise.resolve(state(1)) : new Promise(resolve=>{resolveSnapshot=resolve})},
  subscribe:async next=>{receive=next;return ()=>{closes++}},
 };
 const stop=watchDevice(control,{status:value=>statuses.push(value),snapshot:async value=>{snapshots.push(value.revision)}});
 try {
  await flush();
  receive(state(3));
  receive(state(4));
  resolveSnapshot(state(3));
  await flush();
  assert.deepEqual(statuses,['connecting','online']);
  assert.deepEqual(snapshots,[1,1,4]);
  assert.equal(calls,2);
  assert.equal(closes,0);
 } finally { stop(); }
});

test('marks the verified snapshot current after the device goes online',async()=>{
 const events=[];
 const control={client:{getState:async()=>state(1)},subscribe:async()=>()=>{}};
 const stop=watchDevice(control,{status:value=>events.push(['status',value]),snapshot:async(value,accept)=>events.push(['snapshot',value.revision,accept])});
 await flush();
 assert.deepEqual(events.slice(0,4),[['status','connecting'],['snapshot',1,true],['status','online'],['snapshot',1,false]]);
 stop();
});
