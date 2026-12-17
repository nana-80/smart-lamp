const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const ts=require('typescript');
const file=fs.readFileSync('utils/scheduleDraft.ts','utf8');
const script=ts.transpileModule(file,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const loaded={exports:{}};
new Function('exports',script)(loaded.exports);
const {toMinute,fromMinute,newScheduleDraft,validateSchedule}=loaded.exports;

test('the schedule wheel round-trips every minute including midnight and noon',()=>{
 for(let time=0;time<1440;time++){
   const {hour,minute,pm}=fromMinute(time);
   assert.equal(toMinute(hour,minute,pm),time);
 }
 assert.equal(toMinute(12,0,false),0);
 assert.equal(toMinute(12,0,true),720);
});
test('independent actions allow off-only and overnight drafts and reject same-time paired actions',()=>{
 const draft={...newScheduleDraft(),name:'Quiet hours',targetIds:['light-a']};
 const ids=new Set(draft.targetIds);
 draft.on.minute=1320;
 draft.off.minute=420;
 assert.equal(validateSchedule(draft,ids),null);
 draft.off.minute=1320;
 assert.match(validateSchedule(draft,ids),/different/);
 draft.on.enabled=false;
 assert.equal(validateSchedule(draft,ids),null);
 draft.off.enabled=false;
 assert.match(validateSchedule(draft,ids),/at least one action/);
});
