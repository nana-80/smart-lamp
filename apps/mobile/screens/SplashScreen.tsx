import React, { useEffect, useRef, useState } from 'react';
import { Box, Pressable, Text, VStack } from 'native-base';
import { useRouter } from 'expo-router';
import { AccessibilityInfo, Animated } from 'react-native';
import { storage } from '../services/storage';
import { ProductIllustration } from '../components/ProductIllustration';
import { colors } from '../theme';

export default function SplashScreen() {
  const router = useRouter(); const [drop]=useState(() => new Animated.Value(-140)); const [title]=useState(() => new Animated.Value(0)); const [motto]=useState(() => new Animated.Value(0));
  const active=useRef(true); const navigated=useRef(false);
  useEffect(() => {
    active.current=true; let sequence: Animated.CompositeAnimation | undefined;
    const go = async () => { if (navigated.current) return; navigated.current=true; const seen=await storage.getHasSeenOnboarding(); if(active.current) router.replace(seen ? '/(tabs)' : '/onboarding'); };
    const start=async () => { const reduced=await AccessibilityInfo.isReduceMotionEnabled().catch(()=>false); if(!active.current) return;
      if(reduced) { drop.setValue(0); title.setValue(1); motto.setValue(1); void go(); return; }
      sequence=Animated.sequence([Animated.timing(drop,{toValue:0,duration:1100,useNativeDriver:true}),Animated.timing(title,{toValue:1,duration:1500,useNativeDriver:true}),Animated.delay(500),Animated.timing(motto,{toValue:1,duration:450,useNativeDriver:true}),Animated.delay(400)]);
      sequence.start(({finished})=>{if(finished) void go();});
    };
    void start(); return () => {active.current=false; sequence?.stop();};
  },[drop,motto,router,title]);
  const skip = async () => { if(navigated.current) return; navigated.current=true; const seen=await storage.getHasSeenOnboarding(); if(active.current) router.replace(seen ? '/(tabs)' : '/onboarding'); };
  return <Box flex={1} bg={colors.background.start} alignItems="center" justifyContent="center">
    <VStack alignItems="center" space={5}><Animated.View style={{transform:[{translateY:drop}]}}><ProductIllustration size={220}/></Animated.View>
      <Animated.View style={{opacity:title}}><Text color={colors.text} fontSize="2xl" letterSpacing={7}>EUPHORIA</Text></Animated.View>
      <Animated.View style={{opacity:motto}}><Text color={colors.muted}>Light the way you feel.</Text></Animated.View></VStack>
    <Pressable position="absolute" bottom={12} minH={12} minW={20} alignItems="center" justifyContent="center" onPress={()=>void skip()} accessibilityRole="button" accessibilityLabel="Skip introduction"><Text color={colors.muted}>Skip</Text></Pressable>
  </Box>;
}

