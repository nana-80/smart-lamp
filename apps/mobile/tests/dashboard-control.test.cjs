const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source=fs.readFileSync('utils/coalescedControl.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const loaded={exports:{}};new Function('module','exports',code)(loaded,loaded.exports);
const {createCoalescedControl}=loaded.exports;

test('coalesces rapid changes and sends the final value after an in-flight request',async()=>{
  const calls=[]; let release;
  const sender=createCoalescedControl(patch=>{calls.push(patch);return calls.length===1?new Promise(resolve=>{release=resolve}):Promise.resolve()},()=>assert.fail('unexpected failure'),10);
  sender.update({brightness:10},true);sender.update({brightness:20});sender.update({brightness:85},true);
  assert.deepEqual(calls,[{brightness:10}]);release();
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(calls,[{brightness:10},{brightness:85}]);sender.stop();
});
test('a failed request does not send queued values',async()=>{
  const calls=[]; let rejectFirst;let failures=0;
  const sender=createCoalescedControl(patch=>{calls.push(patch);return new Promise((_,reject)=>{rejectFirst=reject})},()=>failures++,10);
  sender.update({power:true},true);sender.update({brightness:20},true);rejectFirst(Error('offline'));
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(failures,1);assert.deepEqual(calls,[{power:true}]);sender.stop();
});
