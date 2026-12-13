import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';

function gestureTime() { 'worklet'; return Date.now(); }

export function BrightnessTrack({value,disabled,colors,onChange,label = 'Brightness',trackHeight,syncFailed=false}:{value:number;disabled:boolean;label?:string;trackHeight?:number;syncFailed?:boolean;colors:readonly [string,string,...string[]];onChange:(value:number,final:boolean)=>void}) {
  const [width,setWidth]=useState(0);
  const level=useSharedValue(value);
  const dragging=useSharedValue(false);
  const lastSent=useSharedValue(0);
  const external=useSharedValue({value,disabled,syncFailed});
  const released=useSharedValue<number | null>(null);
  useEffect(()=>external.set({value,disabled,syncFailed}),[disabled,external,syncFailed,value]);
  useAnimatedReaction(()=>external.get(), ({value: next, disabled: unavailable, syncFailed: rejected})=>{
    if (unavailable || rejected) {
      released.set(null);
      dragging.set(false);
      level.set(next);
      return;
    }
    if (dragging.get()) return;
    const target=released.get();
    if (target !== null && target !== next) return;
    released.set(null);
    level.set(next);
  });
  const fill=useAnimatedStyle(()=>({transform:[{scaleX:level.get()/100}]}));
  function select(x:number) {
    'worklet';
    if (!width || !dragging.get()) return;
    const next=Math.round(Math.max(0,Math.min(100,x/width*100)));
    level.set(next);
    const now=gestureTime();
    if(now-lastSent.get()>=64){
      lastSent.set(now);
      scheduleOnRN(onChange,next,false);
    }
  }
  const pan=Gesture.Pan().enabled(!disabled).minDistance(0).maxPointers(1)
    .onBegin(event=>{
      released.set(null);
      dragging.set(true);
      lastSent.set(0);
      select(event.x);
    })
    .onUpdate(event=>select(event.x))
    .onFinalize(()=>{
      if (!dragging.get()) return;
      dragging.set(false);
      if (!width || external.get().disabled) return;
      const target=level.get();
      // Keep the last painted position while the final optimistic value crosses to React.
      released.set(external.get().value === target ? null : target);
      scheduleOnRN(onChange,target,true);
    });
  return <GestureDetector gesture={pan}>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label}
      accessibilityState={{disabled}} accessibilityValue={{min:0,max:100,now:value,text:`${value} percent`}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]}
      onAccessibilityAction={event=>{if(!disabled)onChange(Math.max(0,Math.min(100,value+(event.nativeEvent.actionName==='increment'?5:-5))),true);}}
      onLayout={event=>setWidth(event.nativeEvent.layout.width)} style={[StyleSheet.absoluteFill,styles.hitArea]}>
      <View pointerEvents="none" style={[styles.track, trackHeight === undefined ? styles.fullTrack : {height:trackHeight}]}><Animated.View style={[styles.fill,fill]}><LinearGradient colors={colors} style={StyleSheet.absoluteFill}/></Animated.View></View>
    </View>
  </GestureDetector>;
}
const styles=StyleSheet.create({hitArea:{justifyContent:'center'},track:{backgroundColor:'#38393B',borderRadius:999,overflow:'hidden'},fullTrack:{height:'100%'},fill:{width:'100%',height:'100%',transformOrigin:'left center',borderRadius:999,overflow:'hidden'}});
