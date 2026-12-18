import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Keyboard, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors } from '../theme';

type Tone = 'success' | 'error' | 'warning' | 'info';
type Notice = {message:string; tone:Tone; clearance:number};
const icons={success:CircleCheck,error:CircleAlert,warning:TriangleAlert,info:Info};
const tints={success:'#A7C2AF',error:'#E8958F',warning:'#E4B67A',info:colors.neon.primary};
const Feedback = createContext<(message:string,tone?:Tone,clearance?:number)=>void>(()=>{});
export const useFeedback = () => useContext(Feedback);

export function FeedbackProvider({children}:{children:ReactNode}) {
  const [notice,setNotice]=useState<Notice|null>(null);
  const [keyboard,setKeyboard]=useState(0);
  const {bottom}=useSafeAreaInsets();
  const {height}=useWindowDimensions();
  const reduced=useReducedMotion();
  const [motion]=useState(()=>new Animated.Value(0));
  const current=useRef<Notice|null>(null);
  const queue=useRef<Notice[]>([]);
  const show=useCallback((message:string,tone:Tone='info',clearance=76)=>{
    if(current.current?.message===message || queue.current.some(item=>item.message===message)) return;
    const next={message,tone,clearance};
    if(current.current) {queue.current=[...queue.current.slice(-2),next];return;}
    current.current=next;
    setNotice(next);
  },[]);
  const dismiss=useCallback(()=>{
    Animated.timing(motion,{toValue:0,duration:reduced?0:150,useNativeDriver:true}).start(({finished})=>{
      if(!finished) return;
      current.current=queue.current.shift() ?? null;
      setNotice(current.current);
    });
  },[motion,reduced]);
  useEffect(()=>{
    const showEvent=Keyboard.addListener('keyboardDidShow',event=>setKeyboard(event.endCoordinates.screenY));
    const hideEvent=Keyboard.addListener('keyboardDidHide',()=>setKeyboard(0));
    return ()=>{showEvent.remove();hideEvent.remove();};
  },[]);
  useEffect(()=>{
    if(!notice) return;
    motion.setValue(0);
    Animated.timing(motion,{toValue:1,duration:reduced?0:190,useNativeDriver:true}).start();
    AccessibilityInfo.announceForAccessibility?.(notice.message);
    const timer=setTimeout(dismiss,notice.tone==='error' || notice.tone==='warning'?5500:3400);
    return ()=>clearTimeout(timer);
  },[dismiss,motion,notice,reduced]);
  const Icon=notice?icons[notice.tone]:null;
  return <Feedback.Provider value={show}>
    {children}
    <View pointerEvents="box-none" style={[styles.overlay,
      {bottom:Math.max(bottom+(notice?.clearance ?? 76),keyboard?height-keyboard+12:0)}]}>
      {notice && Icon ? <Animated.View accessibilityLiveRegion="polite" style={[styles.toast,{
        opacity:motion,transform:[{translateY:motion.interpolate({inputRange:[0,1],outputRange:[12,0]})}],
      }]}>
        <Icon size={19} color={tints[notice.tone]}/>
        <Text style={styles.message}>{notice.message}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" hitSlop={10} onPress={dismiss}><X size={16} color={colors.muted}/></Pressable>
      </Animated.View> : null}
    </View>
  </Feedback.Provider>;
}

const styles=StyleSheet.create({
  overlay:{position:'absolute',left:0,right:0,alignItems:'center',paddingHorizontal:16,zIndex:100},
  toast:{width:'100%',maxWidth:480,minHeight:48,borderRadius:14,backgroundColor:'#242425',borderWidth:1,borderColor:'#49443B',
    flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:14,paddingVertical:12,elevation:8},
  message:{flex:1,color:colors.text,fontSize:14},
});
