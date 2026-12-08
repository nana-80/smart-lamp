const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function loadApi(ip, calls, fail = false) {
  const source = fs.readFileSync('services/api.ts', 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const client = { get: async (path) => { calls.push(path); if (fail) throw new Error('connection refused'); return { data: { lamps: [{ id: 'lamp-1', name: 'Lamp', isOn: true, brightness: 42, color: '#ffffff' }] } }; } };
  const modules = {
    axios: { __esModule: true, default: { create: () => client } },
    '../services/storage': { storage: { getLampIp: async () => ip } },
    '../types': { PRESET_SCENES: [] },
  };
  const module = { exports: {} };
  const localRequire = (name) => { if (!(name in modules)) throw new Error(`Unexpected dependency: ${name}`); return modules[name]; };
  new Function('require', 'module', 'exports', code)(localRequire, module, module.exports);
  return module.exports.default;
}

test('missing cached connection rejects instead of fabricating a lamp response', async () => {
  const calls = [];
  const api = loadApi(null, calls);
  await assert.rejects(api.getLamps(), /No lamp IP found/);
  assert.deepEqual(calls, []);
});

test('cached legacy connection fails closed without making a request', async () => {
  const calls = [];
  const api = loadApi('192.0.2.1', calls);
  await assert.rejects(api.getLamps(), /Secure lamp connection is not available/);
  assert.deepEqual(calls, []);
});

test('legacy discovery and explicit connections do not make network requests', async () => {
  const calls = [];
  const api = loadApi('192.0.2.1', calls, true);
  await assert.rejects(api.discoverDevices(), /Secure device discovery is not available/);
  await assert.rejects(api.initializeClient('https://example.com'), /Secure lamp connection is not available/);
  assert.deepEqual(calls, []);
});
