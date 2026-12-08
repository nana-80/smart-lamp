import React, { useState } from 'react';
import { HStack, Pressable, Text, VStack } from 'native-base';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Card } from './EuphoriaUI';
import { colors } from '../theme';

export function AppUpdatesCard() {
  const [busy,setBusy]=useState(false);
  const [available,setAvailable]=useState(false);
  const [ready,setReady]=useState(false);
  const [message,setMessage]=useState<string | null>(null);
  const {isUpdatePending}=Updates.useUpdates();
  const pending=ready || isUpdatePending;
  const enabled=Updates.isEnabled && !__DEV__;
  const check=async () => {
    setBusy(true);setMessage(null);setAvailable(false);
    try {
      const result=await Updates.checkForUpdateAsync();
      if(result.isAvailable || result.isRollBackToEmbedded) {setAvailable(true);setMessage('An update is available.');}
      else setMessage('Your app is up to date.');
    } catch {setMessage('Could not check for updates. Check your connection and try again.');}
    finally {setBusy(false);}
  };
  const download=async () => {
    setBusy(true);setMessage(null);
    try {
      const result=await Updates.fetchUpdateAsync();
      if(result.isNew || result.isRollBackToEmbedded) {setReady(true);setAvailable(false);setMessage('Update downloaded. Restart the app to apply it.');}
      else {setAvailable(false);setMessage('No new update was downloaded.');}
    } catch {setMessage('Could not download the update. Check your connection and try again.');}
    finally {setBusy(false);}
  };
  const restart=async () => {setBusy(true);try {await Updates.reloadAsync();} catch {setMessage('Could not restart the app. Please close and reopen it.');setBusy(false);}};
  return <Card><VStack space={2}><Text color={colors.text} fontSize="md">App updates</Text>
    <Text color={colors.muted} fontSize="sm">Version {Constants.nativeAppVersion || 'unknown'} · {Updates.channel || 'no update channel'}</Text>
    <Text color={colors.muted} fontSize="sm">Runtime {Updates.runtimeVersion || 'unavailable'} · {Updates.isEmbeddedLaunch ? 'Built-in version' : Updates.updateId ? `Update ${Updates.updateId}` : 'Update information unavailable'}</Text>
    {!enabled ? <Text color={colors.muted}>Updates are available in a configured release build.</Text> : null}
    {message ? <Text color={colors.muted} accessibilityRole="alert">{message}</Text> : null}
    {pending && !message ? <Text color={colors.muted}>An update is ready. Restart the app to apply it.</Text> : null}
    {enabled ? <HStack space={4}>
      <Pressable accessibilityRole="button" onPress={()=>void check()} isDisabled={busy || pending} minH={12} justifyContent="center"><Text color={colors.neon.primary}>{busy?'Please wait…':'Check for updates'}</Text></Pressable>
      {available && !pending ? <Pressable accessibilityRole="button" onPress={()=>void download()} isDisabled={busy} minH={12} justifyContent="center"><Text color={colors.neon.primary}>Download</Text></Pressable> : null}
      {pending ? <Pressable accessibilityRole="button" onPress={()=>void restart()} isDisabled={busy} minH={12} justifyContent="center"><Text color={colors.neon.primary}>Restart to apply</Text></Pressable> : null}
    </HStack> : null}
  </VStack></Card>;
}
