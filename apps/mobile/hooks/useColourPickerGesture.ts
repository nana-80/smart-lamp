import { useCallback, useEffect, useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { wheelPoint, type WheelPoint } from '../utils/pickerColour';

export function useColourPickerGesture({size, colour, disabled, syncFailed, radius, filledThumb = true, fromPoint, toPoint, onChange}: {
  size: number; colour: string; disabled: boolean; syncFailed: boolean; radius: number; filledThumb?: boolean;
  fromPoint: (point: WheelPoint, colour: string) => string;
  toPoint: (colour: string) => WheelPoint;
  onChange: (colour: string, final: boolean) => void;
}) {
  const external = useSharedValue({colour, disabled, syncFailed});
  const active = useSharedValue(false);
  const released = useSharedValue<string | null>(null);
  const point = useSharedValue(toPoint(colour));
  const shown = useSharedValue(colour);
  const baseColour = useSharedValue(colour);
  const lastSent = useSharedValue({time:0,colour:''});
  const callback = useRef(onChange);
  useEffect(() => { callback.current = onChange; }, [onChange]);
  const notify = useCallback((value: string, final: boolean) => callback.current(value,final), []);
  useEffect(() => external.set({colour,disabled,syncFailed}), [colour,disabled,syncFailed,external]);

  useAnimatedReaction(() => external.get(), next => {
    if (next.disabled || next.syncFailed) {
      active.set(false);
      released.set(null);
    } else {
      if (active.get()) return;
      const target = released.get();
      if (target !== null && next.colour !== target) return;
      released.set(null);
    }
    // A matching acknowledgement preserves the exact finger position after quantisation.
    if (next.colour !== shown.get()) {
      shown.set(next.colour);
      point.set(toPoint(next.colour));
    }
  });

  function select(x: number, y: number) {
    'worklet';
    if (!active.get()) return;
    const nextPoint = wheelPoint(x/size-0.5,y/size-0.5,radius);
    point.set(nextPoint);
    const next = fromPoint(nextPoint,baseColour.get());
    shown.set(next);
    // This worklet runs in response to a gesture, not during React rendering.
    // eslint-disable-next-line react-hooks/purity
    const now = Date.now();
    const previous = lastSent.get();
    if (next !== previous.colour && now-previous.time >= 48) {
      lastSent.set({time:now,colour:next});
      scheduleOnRN(notify,next,false);
    }
  }

  // Gesture callbacks run on the UI thread after rendering, where shared values are safe to access.
  /* eslint-disable react-hooks/refs */
  const gesture = Gesture.Pan().enabled(!disabled).minDistance(0).maxPointers(1)
    .onBegin(event => {
      active.set(true);
      released.set(null);
      baseColour.set(external.get().colour);
      lastSent.set({time:0,colour:''});
      select(event.x,event.y);
    })
    .onUpdate(event => select(event.x,event.y))
    .onFinalize(() => {
      if (!active.get()) return;
      active.set(false);
      const final = shown.get();
      released.set(external.get().colour === final ? null : final);
      scheduleOnRN(notify,final,true);
    });
  /* eslint-enable react-hooks/refs */

  const thumb = useAnimatedStyle(() => ({
    transform: [{translateX:point.get().x*size},{translateY:point.get().y*size}],
    backgroundColor: filledThumb ? shown.get() : 'transparent',
  }));
  return {gesture,thumb};
}
