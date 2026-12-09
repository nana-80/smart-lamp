const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

function loadCommonJs(path, dependencies) {
  const source = fs.readFileSync(path, 'utf8');
  const loaded = {exports:{}};
  new Function('require', 'module', 'exports', source)(name => {
    if (Object.hasOwn(dependencies, name)) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  }, loaded, loaded.exports);
  return loaded.exports;
}

test('input focus and invalid styles use numeric outline widths', () => {
  const {Input} = loadCommonJs('vendor/native-base/lib/commonjs/theme/components/input.js', {'../tools':{}});
  const style = Input.baseStyle({theme:{colors:{primary:{500:'#fff',600:'#eee'},error:{500:'#f00',600:'#d00'}}}});
  function check(value) {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'outlineWidth') assert.equal(typeof child, 'number');
      check(child);
    }
  }
  check(style);
  assert.equal(style._focus._stack.style.outlineWidth, 0);
});

test('modal back handlers remove the subscription returned by React Native', () => {
  let effect;
  let removed = 0;
  let registered = 0;
  const react = {useEffect: fn => {effect = fn;}};
  const backHandler = {addEventListener: (event, handler) => {
    assert.equal(event, 'hardwareBackPress');
    assert.equal(handler(), true);
    registered++;
    return {remove: () => {removed++;}};
  }};
  const hooks = loadCommonJs('vendor/native-base/lib/commonjs/hooks/useKeyboardDismissable.js', {'react':react, 'react-native':{BackHandler:backHandler}});
  hooks.useBackHandler({enabled:false, callback:()=>{}});
  effect()();
  assert.equal(registered, 0);
  hooks.useBackHandler({enabled:true, callback:()=>{}});
  effect()();
  assert.equal(registered, 1);
  assert.equal(removed, 1);
});
