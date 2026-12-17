const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
function load(name) {
 const js=ts.transpileModule(fs.readFileSync('utils/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const mod={exports:{}};
 new Function('module','exports',js)(mod,mod.exports);
 return mod.exports;
}
const {lampEffects,stripEffects,effectHasSpeed}=load('effectCatalog');
const {effectFrame}=load('effectFrame');
const base=[255,190,108];

test('both approved catalogues are complete and render finite preview frames',()=>{
 for(const [names,strip] of [[lampEffects,false],[stripEffects,true]]) {
   assert.equal(new Set(names).size,15);
   for(const name of names) {
     const frames=new Set();
     for(const time of [0,0.11,0.31,0.53,0.76,1.16,24.1,60.1])
       for(const pos of [0,0.2,0.57,0.9]) {
         const frame=effectFrame(name,time,pos,base,strip);
         assert.match(frame.colour,/^#[0-9a-f]{6}$/);
         assert.ok(frame.level>=0 && frame.level<=1);
         frames.add(JSON.stringify(frame));
       }
     assert.ok(frames.size>1,name+' preview should vary by time or position');
   }
 }
});
test('rainbow is fixed, sunrise holds its ending, and meteor travels',()=>{
 assert.equal(effectHasSpeed('rainbow'),false);
 assert.deepEqual(effectFrame('rainbow',0,0.3,base,true),effectFrame('rainbow',0.8,0.3,base,true));
 assert.notDeepEqual(effectFrame('rainbow-flow',0,0.3,base,true),effectFrame('rainbow-flow',0.8,0.3,base,true));
 assert.equal(effectFrame('sunrise',0,0,base,false).level,0);
 assert.deepEqual(effectFrame('sunrise',60,0,base,false),effectFrame('sunrise',90,0,base,false));
 assert.ok(effectFrame('meteor',0.3,0.3,base,true).level>effectFrame('meteor',0.3,0.7,base,true).level);
});
