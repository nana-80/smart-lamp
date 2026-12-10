import React, { useEffect, useState } from 'react';
import { Animated, Image, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { LIGHT_FADE_MS } from '../theme/lightMotion';

/** The brass stays untouched; translucent light layers affect only the shade and bulb. */
export function LivePendant({size,colour,brightness,power,glowOpacity}:{size:number;colour:string;brightness:number;power:boolean;glowOpacity?: Animated.AnimatedInterpolation<number>}) {
  const [intensity]=useState(() => new Animated.Value(power ? brightness/100 : 0));
  useEffect(()=>{const animation=Animated.timing(intensity,{toValue:power?Math.max(0,Math.min(1,brightness/100)):0,duration:LIGHT_FADE_MS,useNativeDriver:true});animation.start();return()=>animation.stop();},[power,brightness,intensity]);
  const width=size*1199/1312;
  const visibleGlow=glowOpacity ?? intensity;
  return <View pointerEvents="none" accessible={false} style={{width:size,height:size,alignItems:'center'}}>
    <View style={{width,height:size}}>
      <Animated.View style={{position:'absolute',left:-width*0.6,top:size*0.5,width:width*2.2,height:size*1.05,opacity:visibleGlow}}><Svg width="100%" height="100%" viewBox="0 0 1000 500"><Defs><RadialGradient id="roomGlow" cx="50%" cy="50%" rx="50%" ry="50%"><Stop offset="0" stopColor={colour} stopOpacity="0.48"/><Stop offset="0.48" stopColor={colour} stopOpacity="0.2"/><Stop offset="1" stopColor={colour} stopOpacity="0"/></RadialGradient></Defs><Ellipse cx="500" cy="250" rx="500" ry="250" fill="url(#roomGlow)"/></Svg></Animated.View>
      <Animated.View style={{position:'absolute',left:0,top:0,width,height:size,opacity:visibleGlow}}><Svg width="100%" height="100%" viewBox="0 0 1199 1312"><Defs><RadialGradient id="pendantAmbient" cx="50%" cy="50%" rx="50%" ry="50%"><Stop offset="0" stopColor={colour} stopOpacity="0.35"/><Stop offset="0.5" stopColor={colour} stopOpacity="0.13"/><Stop offset="1" stopColor={colour} stopOpacity="0"/></RadialGradient></Defs><Ellipse cx="600" cy="1120" rx="500" ry="190" fill="url(#pendantAmbient)"/></Svg></Animated.View>
      <Image source={require('../assets/images/pendant_off.png')} resizeMode="stretch" style={{width,height:size}} />
      <Animated.View style={{position:'absolute',left:0,top:0,width,height:size,opacity:visibleGlow}}><Svg width="100%" height="100%" viewBox="0 0 1199 1312"><Defs><RadialGradient id="pendantShade" cx="50%" cy="50%" rx="50%" ry="50%"><Stop offset="0" stopColor={colour} stopOpacity="0.64"/><Stop offset="0.66" stopColor={colour} stopOpacity="0.26"/><Stop offset="1" stopColor={colour} stopOpacity="0"/></RadialGradient><RadialGradient id="pendantBulb" cx="50%" cy="43%" rx="50%" ry="50%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.96"/><Stop offset="0.35" stopColor={colour} stopOpacity="0.9"/><Stop offset="1" stopColor={colour} stopOpacity="0.15"/></RadialGradient></Defs><Ellipse cx="600" cy="1062" rx="365" ry="55" fill="url(#pendantShade)"/><Ellipse cx="600" cy="1084" rx="101" ry="65" fill="url(#pendantBulb)"/></Svg></Animated.View>
    </View>
  </View>;
}

