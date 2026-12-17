import React, { useEffect, useState } from 'react';
import { NativeModules, Platform } from 'react-native';
import { HStack, Pressable, Text, VStack } from 'native-base';
import { Layers } from 'lucide-react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Card, PrimaryButton } from './EuphoriaUI';
import { colors } from '../theme';

function Detail({ label, value }: { label: string; value: string }) {
  return <HStack justifyContent="space-between" alignItems="center" space={3} py={1} borderBottomWidth={1} borderBottomColor="#393A39">
    <Text color={colors.text} fontSize="sm">{label}</Text><Text color={colors.muted} fontSize="sm" flexShrink={1} textAlign="right">{value}</Text>
  </HStack>;
}
export function AppUpdatesCard() {
  const [busy,setBusy]=useState(false);
  const [available,setAvailable]=useState(false);
  const [ready,setReady]=useState(false);
  const [message,setMessage]=useState<string | null>(null);
  const [buildVersion,setBuildVersion]=useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const getBuildVersion = NativeModules.EuphoriaSecureControl?.getBuildVersion;
    if (Platform.OS === 'android' && typeof getBuildVersion === 'function') {
      void getBuildVersion().then((value: string) => { if (active) setBuildVersion(value); }).catch(() => {});
    }
    return () => { active = false; };
  }, []);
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
  return <Card><VStack space={3}>
    <HStack alignItems="center" space={3}><Layers size={24} color={colors.neon.primary}/><Text color={colors.text} fontSize="lg">App updates</Text></HStack>
    <VStack><Detail label="Version" value={Constants.nativeAppVersion || Constants.expoConfig?.version || 'Unavailable'}/><Detail label="Build" value={buildVersion || 'Unavailable'}/><Detail label="Channel" value={Updates.channel || 'No update channel'}/><Detail label="Runtime" value={Updates.runtimeVersion || 'Unavailable'}/><Detail label="Current update" value={Updates.isEmbeddedLaunch ? 'Built-in version' : Updates.updateId || 'Unavailable'}/></VStack>
    {!enabled ? <Text color={colors.muted} fontSize="sm">{__DEV__ ? 'Update checks are unavailable in this preview.' : 'Update checks are not configured in this build.'}</Text> : null}
    {message ? <Text color={colors.muted} accessibilityRole="alert">{message}</Text> : null}
    {pending && !message ? <Text color={colors.muted}>An update is ready. Restart the app to apply it.</Text> : null}
    <PrimaryButton label={busy ? 'Please wait…' : pending ? 'Restart to apply' : available ? 'Download update' : 'Check for updates'} disabled={busy || !enabled} onPress={()=>void (pending ? restart() : available ? download() : check())} />
    {enabled && available && !pending ? <Pressable accessibilityRole="button" onPress={()=>void check()} isDisabled={busy} minH={12} alignItems="center" justifyContent="center"><Text color={colors.muted}>Check again</Text></Pressable> : null}
  </VStack></Card>;
}
