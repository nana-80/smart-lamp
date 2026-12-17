import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';

export function useEffectPreviewClock(enabled: boolean) {
  const [elapsed,setElapsed]=useState(0);
  const [active,setActive]=useState(AppState.currentState !== 'background');
  const [reduced,setReduced]=useState(true);
  useEffect(() => {
    const state = AppState.addEventListener('change',value=>setActive(value==='active'));
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced);
    let mounted=true;
    const media=Platform.OS==='web' && typeof window!=='undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const syncMedia=()=>setReduced(media?.matches ?? false);
    const syncVisibility=()=>setActive(document.visibilityState==='visible');
    if (media) {
      syncMedia();
      syncVisibility();
      media.addEventListener('change',syncMedia);
      document.addEventListener('visibilitychange',syncVisibility);
    } else {
      void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(mounted)setReduced(value);}).catch(()=>{});
    }
    return ()=>{
      mounted=false;
      state.remove();
      motion.remove();
      media?.removeEventListener('change',syncMedia);
      if(media) document.removeEventListener('visibilitychange',syncVisibility);
    };
  },[]);
  useFocusEffect(useCallback(() => {
    if (!active || reduced || !enabled) return;
    const origin=performance.now();
    const timer=setInterval(()=>setElapsed(performance.now()-origin),100);
    return ()=>clearInterval(timer);
  },[active,reduced,enabled]));
  return elapsed;
}
