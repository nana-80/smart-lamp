import React, { useState } from 'react';
import { View, Text, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { colors } from '../theme';

/** Position is two-dimensional; the horizontal axis approximates warm-to-cool RGB. */
export function WhitePicker({size,disabled,onChange}:{size:number;disabled:boolean;onChange:(colour:string,final:boolean)=>void}) {
  const [position,setPosition]=useState({x:0.5,y:0.5});
  const select=(x:number,y:number,final:boolean)=>{
    if(disabled)return;
    const dx=x-0.5,dy=y-0.5, distance=Math.hypot(dx,dy), scale=distance>0.45?0.45/distance:1;
    const point={x:0.5+dx*scale,y:0.5+dy*scale}; setPosition(point);
    const ratio=Math.max(0,Math.min(1,(point.x-0.05)/0.9));
    const warm=[255,182,109],neutral=[255,240,220],cool=[199,222,255];
    const a=ratio<0.5?warm:neutral,b=ratio<0.5?neutral:cool,t=ratio<0.5?ratio*2:(ratio-0.5)*2;
    onChange('#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('').toUpperCase(),final);
  };
  const move=(event:GestureResponderEvent,final:boolean)=>select(event.nativeEvent.locationX/size,event.nativeEvent.locationY/size,final);
  return <View style={{alignItems:'center'}}><View accessible accessibilityRole="adjustable" accessibilityState={{disabled}} accessibilityLabel="Approximate white tone" accessibilityValue={{min:0,max:100,now:Math.round(position.x*100),text:`${Math.round(position.x*100)} percent toward cool white`}} accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={event=>select(position.x+(event.nativeEvent.actionName==='increment'?0.1:-0.1),position.y,true)} onStartShouldSetResponder={()=>!disabled} onMoveShouldSetResponder={()=>!disabled} onResponderGrant={e=>move(e,false)} onResponderMove={e=>move(e,false)} onResponderRelease={e=>move(e,true)} style={{width:size,height:size}}>
    <Svg width={size} height={size}><Defs><LinearGradient id="whiteTone" x1="0" x2="1" y1="0" y2="0"><Stop offset="0" stopColor="#FFB66D"/><Stop offset="0.5" stopColor="#FFF0DC"/><Stop offset="1" stopColor="#C7DEFF"/></LinearGradient></Defs><Circle cx={size/2} cy={size/2} r={size/2-2} fill="url(#whiteTone)"/><Circle cx={position.x*size} cy={position.y*size} r={10} fill="none" stroke="#FFFFFF" strokeWidth={3}/></Svg>
  </View><Text style={{color:colors.muted,fontSize:11,marginTop:6}}>Warm     ·     Approximate RGB white     ·     Cool</Text></View>;
}
