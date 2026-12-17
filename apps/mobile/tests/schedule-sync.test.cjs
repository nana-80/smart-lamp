const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

function load(file, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', source)(name => {
    assert.ok(Object.hasOwn(dependencies, name), 'Unexpected dependency ' + name);
    return dependencies[name];
  }, module, module.exports);
  return module.exports;
}

test('schedule changes and deletions wait for each target independently across app restarts', async () => {
  const records = new Map();
  const draftUtils = load('utils/scheduleDraft.ts');
  const received = new Map();
  let stripAvailable = false;
  const openStore = () => load('services/scheduleDrafts.ts', {
    '../utils/scheduleDraft': draftUtils,
    '../../../packages/api-client': { DeviceRequestError: class extends Error {} },
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: { getItem: async key => records.get(key), setItem: async (key, value) => records.set(key, value) },
    },
    './secureDevice': {
      secureDevice: target => ({
        newCommandId: async () => 'command',
        client: { syncSchedule: async (_id, _command, definition) => {
          if (target === 'strip' && !stripAvailable) throw new Error('offline');
          received.set(target, definition);
        } },
      }),
    },
  });
  let store = openStore();
  const targets = new Set(['lamp', 'strip']);
  await store.changeScheduleDraft('morning', {
    ...draftUtils.newScheduleDraft(), id: 'morning', name: 'Morning', targetIds: [...targets],
  });
  await store.syncSchedules(targets);
  assert.equal(received.get('lamp').enabled, true);
  assert.deepEqual((await store.loadScheduleDeliveries()).map(item => item.target), ['strip']);

  store = openStore();
  await store.changeScheduleDraft('morning', null);
  await store.syncSchedules(targets);
  assert.equal(received.get('lamp'), null);
  assert.deepEqual(await store.loadScheduleDrafts(), []);
  assert.deepEqual((await store.loadScheduleDeliveries()).map(item => [item.target, item.definition]), [['strip', null]]);

  stripAvailable = true;
  await openStore().syncSchedules(targets);
  assert.equal(received.get('strip'), null);
  assert.deepEqual(await store.loadScheduleDeliveries(), []);
});
