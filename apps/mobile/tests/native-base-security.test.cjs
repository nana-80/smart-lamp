const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');

test('NativeBase uses patched Lodash for theme property selection', () => {
  const nativeBaseRequire = createRequire(require.resolve('native-base/package.json'));
  const metadata = nativeBaseRequire('./package.json');
  assert.equal(metadata.dependencies['lodash.pick'], undefined);
  const pick = nativeBaseRequire('lodash/pick');
  assert.deepEqual(pick({ color: 'blue', spacing: 4 }, ['color']), { color: 'blue' });
  const selected = pick(JSON.parse('{"__proto__":{"polluted":true}}'), ['__proto__.polluted']);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(selected, '__proto__'), false);
});
