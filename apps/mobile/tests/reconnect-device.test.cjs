const test=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs'); const ts=require('typescript');
function compile(file,deps){const text=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;const out={exports:{}};new Function('require','module','exports',text)(name=>{if(name in deps)return deps[name];throw Error(name)},out,out.exports);return out.exports;}
const api=compile('../../packages/api-client/index.ts',{}); const stream=compile('../../packages/api-client/state-stream.ts',{'./index':api});
const {watchDevice}=compile('services/reconnectDevice.ts',{'../../../packages/api-client/state-stream':stream});
const state=(revision,bootId='boot')=>({power:true,brightness:50,color:{r:1,g:2,b:3},effect:{name:'static',periodMs:1000},revision,bootId});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('disconnect retries and reloads an authenticated snapshot before resuming',async()=>{
 let calls=0, disconnect, closeCount=0, timer, delays=[]; const seen=[],statuses=[];
 const control={client:{getState:async()=>state(++calls)},subscribe:async(_next,down)=>{disconnect=down;return ()=>closeCount++;}};
 const stop=watchDevice(control,{status:x=>statuses.push(x),snapshot:async(x)=>{seen.push(x)}},(fn,ms)=>{timer=fn;delays.push(ms);return 1},()=>{});
 await flush(); assert.equal(calls,1); disconnect(); assert.equal(statuses.at(-1),'reconnecting'); assert.equal(closeCount,1); assert.deepEqual(delays,[1000]);
 timer(); await flush(); assert.equal(calls,2); assert.equal(seen.at(-1).revision,2); assert.equal(statuses.at(-1),'online'); stop();
});
test('repeated connection failures back off and cancellation stops retries',async()=>{
 let calls=0,timer,delay=[]; const statuses=[]; const control={client:{getState:async()=>{calls++;throw Error('offline')}},subscribe:async()=>()=>{}};
 const stop=watchDevice(control,{status:x=>statuses.push(x),snapshot:async()=>{}},(fn,ms)=>{timer=fn;delay.push(ms);return 1},()=>{timer=null});
 await flush(); timer(); await flush(); assert.deepEqual(delay,[1000,2000]); stop(); assert.equal(timer,null); assert.equal(statuses.at(-1),'unavailable'); assert.equal(calls,2);
});

test('marks the verified snapshot current after the device goes online',async()=>{
 const events=[];
 const control={client:{getState:async()=>state(1)},subscribe:async()=>()=>{}};
 const stop=watchDevice(control,{status:value=>events.push(['status',value]),snapshot:async(value,accept)=>events.push(['snapshot',value.revision,accept])});
 await flush();
 assert.deepEqual(events.slice(0,4),[['status','connecting'],['snapshot',1,true],['status','online'],['snapshot',1,false]]);
 stop();
});