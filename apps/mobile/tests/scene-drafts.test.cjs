const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('services/sceneDrafts.ts','utf8');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
const moduleValue = {exports:{}};
new Function('require','module','exports',code)((name) => {
  if (name === '@react-native-async-storage/async-storage') return {__esModule:true,default:{}};
  throw new Error(name);
},moduleValue,moduleValue.exports);
const { SceneDraftStore } = moduleValue.exports;
function memory(initial = null) { let value = initial; return {getItem:async()=>value,setItem:async(_key,v)=>{value=v;},raw:()=>value}; }
test('scene drafts persist, edit and delete without device traffic',async()=>{
  const storage=memory(); const store=new SceneDraftStore(storage);
  const draft={id:'draft-1',name:'Relax',color:'#FF9933',brightness:0};
  await store.save(draft); const reloaded=new SceneDraftStore(storage); assert.deepEqual(await reloaded.list(),[draft]);
  await reloaded.save({...draft,brightness:50}); assert.equal((await reloaded.list())[0].brightness,50);
  await reloaded.remove('draft-1'); assert.deepEqual(await reloaded.list(),[]);
});
test('invalid or corrupt drafts cannot overwrite stored data',async()=>{
  const storage=memory('not-json'); const store=new SceneDraftStore(storage);
  await assert.rejects(store.save({id:'draft-1',name:'Relax',color:'#112233',brightness:50}));
  assert.equal(storage.raw(),'not-json');
  const clean=memory(); const other=new SceneDraftStore(clean);
  await assert.rejects(other.save({id:'bad/id',name:'Relax',color:'#112233',brightness:50}));
  assert.equal(clean.raw(),null);
});

test('detaches only scene drafts linked to a removed light', async()=>{
 const store=new SceneDraftStore(memory());
 const base={name:'Relax',color:'#FF9933',brightness:20};
 await store.save({...base,id:'a',deviceId:'lamp1'});
 await store.save({...base,id:'b',deviceId:'lamp2'});
 await store.detachDevice('lamp1');
 assert.deepEqual(await store.list(),[{...base,id:'a'},{...base,id:'b',deviceId:'lamp2'}]);
});
