const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('utils/developmentPairing.ts', 'utf8');
const code = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const loaded = {exports:{}};
new Function('module', 'exports', code)(loaded, loaded.exports);
const {developmentTestProof} = loaded.exports;

test('shared development pairing is limited to the staging application', () => {
  assert.equal(developmentTestProof('com.euphoria.staging'), '01'.repeat(32));
  assert.equal(developmentTestProof('com.euphoria.app'), null);
  assert.equal(developmentTestProof(undefined), null);
  assert.equal(developmentTestProof('com.euphoria.staging.evil'), null);
});
