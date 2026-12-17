const test=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs');
const app=require('../app.json').expo; const eas=require('../eas.json'); const resolve=require('../app.config.js');
const manifest=fs.readFileSync('android/app/src/main/AndroidManifest.xml','utf8');
const strings=fs.readFileSync('android/app/src/main/res/values/strings.xml','utf8');
const gradle=fs.readFileSync('android/app/build.gradle','utf8');
test('Expo and Android update settings share the project, runtime and enabled state',()=>{
 assert.equal(app.updates.url,`https://u.expo.dev/${app.extra.eas.projectId}`);
 assert.equal(app.updates.requestHeaders['expo-channel-name'],'${updateChannel}');
 assert.ok(manifest.includes('android:usesCleartextTraffic="false"'));
 assert.ok(manifest.includes('android:networkSecurityConfig="@xml/network_security_config"'));
 assert.ok(manifest.includes(`android:value="${app.updates.url}"`));
 assert.ok(manifest.includes(`android:name="expo.modules.updates.ENABLED" android:value="${app.updates.enabled}"`));
 assert.equal(app.updates.checkAutomatically,'ON_LOAD');
 assert.ok(manifest.includes('android:name="expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH" android:value="ALWAYS"'));
 assert.match(strings, new RegExp(`<string\\s+name="expo_runtime_version"(?:\\s+[^>]*)?>${app.runtimeVersion.replaceAll('.', '\\.')}</string>`));
 assert.ok(gradle.includes(`versionName "${app.version}"`));
 assert.ok(manifest.includes('${updateChannel}'));
});
test('build variants map to their own app identities and channels',()=>{
 const previous=process.env.APP_VARIANT;
 try {
  for(const [variant,id] of [['staging','com.euphoria.staging'],['production','com.euphoria.app']]) {
   process.env.APP_VARIANT=variant; assert.equal(resolve({config:app}).android.package,id);
   assert.equal(resolve({config:app}).ios.bundleIdentifier,id);
   assert.equal(eas.build[variant].channel,variant); assert.equal(eas.build[variant].env.APP_VARIANT,variant);
   assert.ok(gradle.includes(`applicationId "${id}"`)); assert.ok(gradle.includes(`updateChannel: "${variant}"`));
  }
  process.env.APP_VARIANT='unknown'; assert.throws(()=>resolve({config:app}),/Unknown APP_VARIANT/);
 } finally { if(previous===undefined) delete process.env.APP_VARIANT; else process.env.APP_VARIANT=previous; }
});

test('release builds request remote build-number increments',()=>{
 assert.equal(eas.cli.appVersionSource,'remote');
 for(const profile of ['staging','production','production-aab']) assert.equal(eas.build[profile].autoIncrement,true);
});

test('iOS configuration describes Bluetooth and local-network discovery',()=>{
 const plist=app.ios.infoPlist;
 assert.ok(plist.NSBluetoothAlwaysUsageDescription);
 assert.ok(plist.NSLocalNetworkUsageDescription);
 assert.ok(plist.NSBonjourServices.includes('_euphoria._tcp'));
});

test('Expo native configuration retains the Gradle channel placeholder', async () => {
 const { AndroidConfig } = require('@expo/config-plugins');
 const native = await AndroidConfig.Manifest.readAndroidManifestAsync('android/app/src/main/AndroidManifest.xml');
 const configured = await AndroidConfig.Updates.setUpdatesConfigAsync(process.cwd(), app, native, require('expo-updates/package.json').version);
 const metadata = configured.manifest.application[0]['meta-data'];
 const headers = metadata.find(item => item.$['android:name'] === 'expo.modules.updates.UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY');
 assert.deepEqual(JSON.parse(headers.$['android:value']), { 'expo-channel-name': '${updateChannel}' });
});
