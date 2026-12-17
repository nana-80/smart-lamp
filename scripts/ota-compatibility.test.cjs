'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { compatibleBuild, runtimeForProfile } = require('./ota-compatibility.cjs');

const hash = 'a'.repeat(40);
const build = { id: 'build-1', status: 'FINISHED', platform: 'ANDROID', buildProfile: 'staging', appIdentifier: 'com.euphoria.staging', updateChannel: { name: 'staging' }, runtime: { version: '2.0.0' }, fingerprint: { hash } };

test('accepts only a finished Android build with the exact fingerprint, runtime and profile', () => {
  assert.equal(compatibleBuild([build], hash, '2.0.0', 'staging'), build);
  for (const change of [{ status: 'IN_QUEUE' }, { platform: 'IOS' }, { buildProfile: 'production' }, { appIdentifier: 'com.euphoria.app' }, { updateChannel: { name: 'production' } }, { runtime: { version: '1.0.0' } }, { fingerprint: { hash: 'b'.repeat(40) } }]) {
    assert.equal(compatibleBuild([{ ...build, ...change }], hash, '2.0.0', 'staging'), undefined);
  }
});

test('fails closed for malformed metadata or unsupported profiles', () => {
  for (const args of [[{}, hash, '2.0.0', 'staging'], [[], '', '2.0.0', 'staging'], [[], hash, '', 'staging'], [[], hash, '2.0.0', 'preview']]) {
    assert.throws(() => compatibleBuild(...args), /Invalid/);
  }
});

test('rejects a runtime shared by matching and different or unknown native builds', () => {
  for (const fingerprint of [{ hash: 'b'.repeat(40) }, undefined]) {
    assert.throws(() => compatibleBuild([build, { ...build, id: 'other', fingerprint }], hash, '2.0.0', 'staging'), /Multiple native fingerprints/);
  }
  assert.equal(compatibleBuild([build, { ...build, id: 'same' }], hash, '2.0.0', 'staging'), build);
  assert.equal(compatibleBuild([build, { ...build, runtime: { version: 'other' }, fingerprint: { hash: 'b'.repeat(40) } }], hash, '2.0.0', 'staging'), build);
});

test('accepts EAS CLI JSON when the app ID is covered by the matching native fingerprint', () => {
  const { appIdentifier, updateChannel, runtime, ...fields } = build;
  const cliBuild = { ...fields, channel: updateChannel.name, runtimeVersion: runtime.version };
  assert.equal(compatibleBuild([cliBuild], hash, '2.0.0', 'staging'), cliBuild);
  assert.equal(compatibleBuild([{ ...cliBuild, appIdentifier: 'com.euphoria.app' }], hash, '2.0.0', 'staging'), undefined);
});

test('validates the Expo project, application ID and Android runtime', () => {
  const app = { android: { package: 'com.euphoria.staging', runtimeVersion: '2.1.0' }, runtimeVersion: '2.0.0', extra: { eas: { projectId: '6a1f2f42-34d6-42af-bb5e-e86ddf7cecb3' } } };
  assert.equal(runtimeForProfile(app, 'staging'), '2.1.0');
  assert.throws(() => runtimeForProfile(app, 'production'), /application ID/);
  assert.throws(() => runtimeForProfile({ ...app, extra: { eas: { projectId: 'wrong' } } }, 'staging'), /project/);
});
