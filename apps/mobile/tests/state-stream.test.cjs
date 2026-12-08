const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function compile(path,imports) { const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText; const m={exports:{}}; new Function('require','module','exports',code)((name)=>{if(!(name in imports))throw Error(name);return imports[name];},m,m.exports); return m.exports; }
const core=compile('../../packages/api-client/index.ts',{});
const {StateReconciler}=compile('../../packages/api-client/state-stream.ts',{'./index':core});
const state=(revision,bootId='boot-a')=>({power:true,brightness:40,color:{r:1,g:2,b:3},effect:{name:'static',periodMs:2000},revision,bootId});
test('requires snapshot and applies consecutive revisions',()=>{
 const r=new StateReconciler(); assert.equal(r.receive({type:'state',state:state(1)}),'resync'); assert.equal(r.acceptSnapshot(state(1)),true); assert.equal(r.receive({type:'state',state:state(2)}),'applied'); assert.equal(r.state.revision,2); assert.equal(r.receive({type:'state',state:state(1)}),'ignored');
});
test('gaps, reboot and disconnection require a fresh snapshot',()=>{
 const r=new StateReconciler(); r.acceptSnapshot(state(1)); assert.equal(r.receive({type:'state',state:state(3)}),'resync'); assert.equal(r.state.revision,1); assert.equal(r.stale,true);
 assert.equal(r.acceptSnapshot(state(3)),true); assert.equal(r.receive({type:'state',state:state(1,'boot-b')}),'resync'); assert.equal(r.acceptSnapshot(state(1,'boot-b')),true); r.disconnected(); assert.equal(r.receive({type:'state',state:state(2,'boot-b')}),'resync');
});
test('malformed events cannot update state and returned state is isolated',()=>{
 const r=new StateReconciler(); r.acceptSnapshot(state(2)); const copy=r.state; copy.color.r=99; assert.equal(r.state.color.r,1); assert.equal(r.receive({type:'state',state:{revision:3}}),'resync'); assert.equal(r.acceptSnapshot(state(1)),false);
});
