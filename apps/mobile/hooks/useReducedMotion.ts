import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    const media = Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const update = () => setReduced(media?.matches ?? false);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      if (active) setReduced(value);
    });
    if (media) {
      update();
      media.addEventListener('change', update);
    } else {
      void AccessibilityInfo.isReduceMotionEnabled().then(value => {
        if (active) setReduced(value);
      }).catch(() => {});
    }
    return () => {
      active = false;
      listener.remove();
      media?.removeEventListener('change', update);
    };
  }, []);
  return reduced;
}
