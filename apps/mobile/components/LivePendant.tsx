import React, { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Image, Platform, View, type ImageSourcePropType, type ImageStyle } from 'react-native';
import Reanimated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { LIGHT_FADE_MS } from '../theme/lightMotion';

/** The brass stays untouched; translucent light layers affect only the shade and bulb. */
export const LivePendant = memo(function LivePendant({size,colour,brightness,power,glowOpacity,brighterGlow=false,focusedGlow=false}:{size:number;colour:string;brightness:number;power:boolean;brighterGlow?:boolean;focusedGlow?:boolean;glowOpacity?: Animated.AnimatedInterpolation<number>}) {
  const [powerOpacity] = useState(() => new Animated.Value(power ? 1 : 0));
  const [brightnessOpacity] = useState(() => new Animated.Value(brightness / 100));
  useEffect(() => {
    const animation = Animated.timing(powerOpacity,{toValue:power ? 1 : 0,duration:LIGHT_FADE_MS,useNativeDriver:true});
    animation.start();
    return () => animation.stop();
  },[power,powerOpacity]);
  useEffect(() => {
    const animation = Animated.timing(brightnessOpacity,{
      toValue:Math.max(0,Math.min(1,brightness/100)),duration:80,useNativeDriver:true,
    });
    animation.start();
    return () => animation.stop();
  },[brightness,brightnessOpacity]);
  const intensity = useMemo(() => Animated.multiply(powerOpacity,brightnessOpacity),[powerOpacity,brightnessOpacity]);
  const tint = useAnimatedStyle(() => ({tintColor:withTiming(colour,{duration:80})}),[colour]);
  // React Native Web resolves image tint while rendering the Image component.
  const glowImage = (source:ImageSourcePropType,style:ImageStyle) => Platform.OS === 'web'
    ? <Image source={source} resizeMode="stretch" style={[style,{tintColor:colour}]}/>
    : <Reanimated.Image source={source} resizeMode="stretch" style={[style,tint]}/>;
  const width=size*1199/1312;
  const visibleGlow=glowOpacity ?? intensity;
  const unit = size / 1312;
  return <View pointerEvents="none" accessible={false} style={{width:size,height:size,alignItems:'center'}}>
    <View style={{width,height:size}}>
      <Animated.View style={{position:'absolute',left:0,top:0,width,height:size,opacity:visibleGlow}}>
        {glowImage(require('../assets/images/pendant-glow-room.png'),
          {position:'absolute',left:focusedGlow ? -width*.09 : -width*.6,top:size*(focusedGlow ? .75 : brighterGlow ? .62 : .5),width:width*(focusedGlow ? 1.18 : 2.2),height:size*(focusedGlow ? .55 : brighterGlow ? 1.25 : 1.05),opacity:focusedGlow ? .52 : brighterGlow ? 1 : .79})}
        {glowImage(require('../assets/images/pendant-glow-ambient.png'),
          {position:'absolute',left:100*unit,top:930*unit,width:1000*unit,height:380*unit,opacity:brighterGlow?1:.76})}
      </Animated.View>
      <Image source={require('../assets/images/pendant_off.png')} resizeMode="stretch" style={{width,height:size}} />
      <Animated.View style={{position:'absolute',left:0,top:0,width,height:size,opacity:visibleGlow}}>
        {glowImage(require('../assets/images/pendant-glow-shade.png'),
          {position:'absolute',left:235*unit,top:1007*unit,width:730*unit,height:110*unit,opacity:brighterGlow?1:.85})}
        {glowImage(require('../assets/images/pendant-glow-bulb.png'),
          {position:'absolute',left:499*unit,top:1019*unit,width:202*unit,height:130*unit})}
        <Image source={require('../assets/images/pendant-glow-core.png')} resizeMode="stretch"
          style={{position:'absolute',left:516*unit,top:1021*unit,width:168*unit,height:116*unit}}/>
      </Animated.View>
    </View>
  </View>;
});
