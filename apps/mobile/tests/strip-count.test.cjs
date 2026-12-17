const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const js = ts.transpileModule(fs.readFileSync('utils/stripCount.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const mod = {exports:{}};
new Function('module','exports',js)(mod,mod.exports);
const {validateStripCount, calculateStripCount} = mod.exports;
const bounds = {min:1,max:240};

test('direct count uses device bounds and only accepts whole positive pixels', () => {
  for (const value of ['0','241','1.5','-1','1e2','', '9007199254740992']) assert.equal(validateStripCount(value,bounds),null);
  assert.equal(validateStripCount(' 240 ',bounds),240);
  assert.equal(validateStripCount('1',{min:0,max:240}),null);
});

test('density and length must produce an exact whole pixel count within device bounds', () => {
  assert.equal(calculateStripCount('60','1.5',bounds),90);
  assert.equal(calculateStripCount('30','0.1',bounds),3);
  for (const [density,length] of [['30','0.05'],['60','4.1'],['60','0'],['1e2','1'],['60','1.1234567']]) {
    assert.equal(calculateStripCount(density,length,bounds),null);
  }
});

test('strip preview maps every configured pixel in serpentine order', () => {
  const previewSource = fs.readFileSync('components/StripPreview.tsx','utf8');
  const compiled = ts.transpileModule(previewSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const preview = {exports:{}};
  new Function('require','module','exports',compiled)(() => ({}),preview,preview.exports);
  const {stripPositions} = preview.exports;
  for (const count of [1,2,10,63,120,1024]) {
    const points=stripPositions(count);
    assert.equal(points.length,count);
    assert.equal(new Set(points.map(({x,y})=>x+','+y)).size,count);
    for (let i=1;i<points.length;i++) assert.ok(points[i].y >= points[i-1].y);
  }
  const dense = stripPositions(120);
  assert.ok(dense.some(p => p.x < 30 && p.y > 24 && p.y < 50));
  assert.ok(dense.some(p => p.x > 230 && p.y > 50 && p.y < 76));
  assert.ok(dense.some(p => p.x < 30 && p.y > 76 && p.y < 102));
  assert.ok(dense[0].x > dense[1].x);
  assert.ok(dense.at(-1).x > dense.at(-2).x);
  assert.deepEqual(stripPositions(0),[]);
});
