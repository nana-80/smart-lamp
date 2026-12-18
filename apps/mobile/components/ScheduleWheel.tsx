import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { colors } from '../theme';

const height=44;
export function ScheduleWheel({values,selected,onSelect,label,disabled=false}:{
  values:readonly string[];selected:number;onSelect:(index:number)=>void;label:string;disabled?:boolean;
}) {
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const reduced=useReducedMotion();
  const [offset]=useState(()=>({x:0,y:selected*height}));
  const initialized=useRef(false);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  const change=(index:number)=>{
    const next=Math.max(0,Math.min(values.length-1,index));
    if(timer.current)clearTimeout(timer.current);
    onSelect(next);
    scroll.current?.scrollTo({y:next*height,animated:Platform.OS!=='web' && !reduced});
  };
  const commit=(offsetY:number)=>onSelect(Math.max(0,Math.min(values.length-1,Math.round(offsetY/height))));
  return <View style={[styles.wheel,disabled && styles.disabled]} accessible accessibilityRole="adjustable"
    accessibilityLabel={label} accessibilityValue={{text:values[selected]}} accessibilityState={{disabled}}
    accessibilityActions={[{name:'increment'},{name:'decrement'}]}
    onAccessibilityAction={event=>{if(!disabled)change(selected+(event.nativeEvent.actionName==='increment'?1:-1));}}>
    <View pointerEvents="none" style={styles.highlight}/>
    <ScrollView ref={scroll} contentOffset={offset} contentContainerStyle={styles.items}
      onContentSizeChange={()=>{
        if (Platform.OS==='web' && !initialized.current) {
          initialized.current=true;
          scroll.current?.scrollTo({y:offset.y,animated:false});
        }
      }}
      scrollEnabled={!disabled} nestedScrollEnabled keyboardShouldPersistTaps="always"
      decelerationRate="fast" snapToInterval={height} showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={Platform.OS==='web' ? event=>{
        if(disabled)return;
        if(timer.current)clearTimeout(timer.current);
        const y=event.nativeEvent.contentOffset.y;
        timer.current=setTimeout(()=>commit(y),90);
      } : undefined}
      onScrollEndDrag={event=>{if(!disabled)commit(event.nativeEvent.contentOffset.y);}}
      onMomentumScrollEnd={event=>{if(!disabled)commit(event.nativeEvent.contentOffset.y);}}>
      {values.map((value,index)=><Pressable key={value} disabled={disabled} onPress={()=>change(index)} style={styles.item}
        accessibilityRole="button" accessibilityLabel={label+' '+value}>
        <Text style={[styles.value,index===selected && styles.selected]}>{value}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
}
const styles=StyleSheet.create({
  wheel:{flex:1,height:height*3},items:{paddingVertical:height},
  highlight:{position:'absolute',top:height,left:0,right:0,height,borderRadius:8,backgroundColor:colors.cardActive},
  item:{height,alignItems:'center',justifyContent:'center'},
  value:{fontSize:21,color:colors.muted},selected:{color:colors.neon.primary,fontWeight:'700'},
  disabled:{opacity:0.45},
});
