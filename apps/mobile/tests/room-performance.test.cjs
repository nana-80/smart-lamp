const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const moduleValue={exports:{}};
const source=ts.transpileModule(fs.readFileSync('services/lightCommands.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
new Function('require','module','exports',source)(()=>({DeviceRequestError:class extends Error{}}),moduleValue,moduleValue.exports);
const {LightCommands}=moduleValue.exports;
for(const count of [1,2,5,10]) test(`simulated ${count} lights converge with bounded concurrency`,async()=>{
  const states=new Map();
  const samples=[];
  let active=0,peak=0,writes=0;
  const initial=()=>({power:true,brightness:1,color:{r:255,g:255,b:255},effect:{name:'static',periodMs:2000},bootId:'simulation',revision:1});
  const commands=new LightCommands({
    online:()=>true,snapshot:id=>states.get(id),pending:()=>{},observe:async(id,state)=>states.set(id,state),
    transport:id=>({supportsGuard:async()=>true,read:async()=>states.get(id)??initial(),send:async(patch,guard)=>{
      active++;peak=Math.max(peak,active);writes++;
      await new Promise(resolve=>setTimeout(resolve,5));
      active--;
      return {...guard,...patch,revision:guard.revision+1};
    }}),
  },3,5);
  for(let round=0;round<10;round++){
    const start=performance.now();
    await Promise.all(Array.from({length:count},async(_,index)=>{
      const result=await commands.update('sim-'+index,{brightness:round+10},true,{room:true});
      assert.equal(result,'confirmed');samples.push(performance.now()-start);
    }));
  }
  samples.sort((a,b)=>a-b);
  assert.ok(peak<=3);assert.equal(active,0);assert.equal(writes,count*10);
  assert.ok([...states.values()].every(state=>state.brightness===19));
  console.log(JSON.stringify({simulation:true,devices:count,injectedSendMs:5,writes,peakConcurrency:peak,medianMs:samples[Math.floor(samples.length/2)],p95Ms:samples[Math.ceil(samples.length*.95)-1]}));
});
