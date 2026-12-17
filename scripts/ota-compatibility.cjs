'use strict';

const fs = require('node:fs');

function compatibleBuild(builds, fingerprint, runtime, profile) {
  if (!Array.isArray(builds) || !/^[0-9a-f]{40,128}$/i.test(fingerprint || '') ||
      typeof runtime !== 'string' || !runtime || !['staging', 'production'].includes(profile)) {
    throw new Error('Invalid build metadata, fingerprint, runtime or profile.');
  }
  const expectedPackage = profile === 'staging' ? 'com.euphoria.staging' : 'com.euphoria.app';
  // A channel serves an update to every installation with this runtime, not
  // just the particular build whose fingerprint happened to match.
  const candidates = builds.filter(build => build && build.status === 'FINISHED' && build.platform === 'ANDROID' &&
    build.buildProfile === profile && (build.updateChannel?.name ?? build.channel) === profile &&
    (build.appIdentifier === undefined || build.appIdentifier === expectedPackage) &&
    (build.runtime?.version ?? build.runtimeVersion) === runtime);
  const match = candidates.find(build => build.fingerprint?.hash === fingerprint);
  if (match && candidates.some(build => build.fingerprint?.hash !== fingerprint)) {
    throw new Error(`Multiple native fingerprints share the ${profile} runtime ${runtime}; an OTA would reach all of them. Use a new runtime and APK to isolate the release.`);
  }
  return match;
}

function runtimeForProfile(app, profile) {
  if (!['staging', 'production'].includes(profile)) throw new Error('Unsupported release profile.');
  const expectedPackage = profile === 'staging' ? 'com.euphoria.staging' : 'com.euphoria.app';
  if (app?.android?.package !== expectedPackage || app.extra?.eas?.projectId !== '6a1f2f42-34d6-42af-bb5e-e86ddf7cecb3') {
    throw new Error('The Expo project or Android application ID does not match the requested release profile.');
  }
  return app.android.runtimeVersion ?? app.runtimeVersion;
}

if (require.main === module) {
  try {
    const [fingerprintPath, buildsPath, appConfigPath, profile] = process.argv.slice(2);
    const fingerprint = JSON.parse(fs.readFileSync(fingerprintPath, 'utf8'));
    const builds = JSON.parse(fs.readFileSync(buildsPath, 'utf8'));
    const app = JSON.parse(fs.readFileSync(appConfigPath, 'utf8'));
    const runtime = runtimeForProfile(app, profile);
    if (Array.isArray(builds) && builds.length >= 50) {
      throw new Error('The build list may be truncated; inspect the complete release history before publishing.');
    }
    const match = compatibleBuild(builds, fingerprint.hash, runtime, profile);
    if (!match) {
      const candidates = builds.filter(build => build && build.platform === 'ANDROID' && build.buildProfile === profile)
        .map(build => ({id: build.id, status: build.status, channel: build.updateChannel?.name ?? build.channel,
          runtime: build.runtime?.version ?? build.runtimeVersion, fingerprint: build.fingerprint?.hash}));
      console.error('Candidate OTA:', JSON.stringify({profile, runtime, fingerprint: fingerprint.hash}));
      console.error('Available builds:', JSON.stringify(candidates));
      throw new Error(`No finished Android ${profile} build matches this native fingerprint and runtime. Build and install a compatible APK before releasing an update.`);
    }
    console.log(`Compatible ${profile} build found: ${match.id}`);
  } catch (error) {
    console.error(`OTA compatibility check failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { compatibleBuild, runtimeForProfile };
