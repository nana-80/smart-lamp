const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

const source = fs.readFileSync('utils/controlDraft.ts', 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const result = { exports: {} };
new Function('module', 'exports', js)(result, result.exports);
const { controlDraftFor, updateControlDraft } = result.exports;

test('control drafts preserve edits and reset when a new device state arrives', () => {
  const first = { color: { r: 1, g: 2, b: 255 }, brightness: 0, power: false, bootId: 'boot', revision: 1 };
  const original = controlDraftFor(first, null, 'lamp-a');
  assert.deepEqual([original.colour, original.brightness, original.power], ['#0102FF', 0, false]);
  const edited = updateControlDraft(first, original, { brightness: 42 }, 'lamp-a');
  assert.equal(controlDraftFor({ ...first }, edited, 'lamp-a').brightness, 42);
  assert.equal(controlDraftFor(first, edited, 'lamp-b').brightness, 0);
  const second = { ...first, brightness: 70, revision: 2 };
  assert.equal(controlDraftFor(second, edited, 'lamp-a').brightness, 70);
  const preview = updateControlDraft(undefined, null, { power: false });
  assert.equal(controlDraftFor(undefined, preview).power, false);
});
