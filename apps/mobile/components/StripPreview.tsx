import { useEffect, useId, useMemo, useState } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';
import type { Effect } from '../../../packages/api-client';
import { effectFrame } from '../utils/effectFrame';
import { LIGHT_FADE_MS } from '../theme/lightMotion';

const left = 30;
const right = 230;
const top = 24;
const gap = 26;
const bendRadius = gap / 2;
const straightLength = right - left;
const bendLength = Math.PI * bendRadius;
const pathLength = 4 * straightLength + 3 * bendLength;
const stripPath = `M ${right} ${top} H ${left}
  A ${bendRadius} ${bendRadius} 0 0 0 ${left} ${top+gap} H ${right}
  A ${bendRadius} ${bendRadius} 0 0 1 ${right} ${top+2*gap} H ${left}
  A ${bendRadius} ${bendRadius} 0 0 0 ${left} ${top+3*gap} H ${right}`;

export function stripPositions(count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 1024) return [];
  const foldLength = straightLength + bendLength;
  return Array.from({length:count}, (_, index) => {
    const distance = (index + 0.5) * pathLength / count;
    const row = Math.floor(distance / foldLength);
    const offset = distance - row * foldLength;
    const towardsLeft = row % 2 === 0;
    const y = top + row * gap;
    if (offset <= straightLength) return {x:towardsLeft ? right-offset : left+offset,y};
    const angle = (offset-straightLength) / bendRadius;
    return {
      x:towardsLeft ? left-bendRadius*Math.sin(angle) : right+bendRadius*Math.sin(angle),
      y:y+bendRadius*(1-Math.cos(angle)),
    };
  });
}

export function StripPreview({count,size,colour,brightness,power,effect,cycles=0,downwardGlow=true}: {
  count:number; size:number; colour:string; brightness:number; power:boolean; effect:Effect['name']; cycles?:number; downwardGlow?:boolean;
}) {
  const [powerOpacity] = useState(() => new Animated.Value(power ? 1 : 0));
  useEffect(() => {
    const fade = Animated.timing(powerOpacity,{toValue:power ? 1 : 0,duration:LIGHT_FADE_MS,useNativeDriver:true});
    fade.start();
    return () => fade.stop();
  },[power,powerOpacity]);
  const glowId = 'stripDownwardGlow'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const points = useMemo(() => stripPositions(count),[count]);
  const geometry = useMemo(() => {
    const diameter = Math.min(5.2,pathLength/Math.max(1,count)*0.55);
    const radius = diameter/2;
    return points.map(({x,y}) =>
      `M${(x-radius).toFixed(3)} ${y.toFixed(3)} a${radius} ${radius} 0 1 0 ${diameter} 0 a${radius} ${radius} 0 1 0 -${diameter} 0`);
  },[points,count]);
  const unlit = useMemo(() => geometry.join(' '),[geometry]);
  const dots = useMemo(() => {
    const groups = new Map<string,{fill:string;level:number;paths:string[]}>();
    const rgb = [1,3,5].map(start=>parseInt(colour.slice(start,start+2),16) || 0) as [number,number,number];
    for (const [index,dotPath] of geometry.entries()) {
      const position = index / count;
      const frame = effectFrame(effect,cycles,position,rgb,true);
      const fill=frame.colour;
      const level=Math.round(frame.level*24)/24;
      const key = fill+'-'+level;
      const group = groups.get(key) ?? {fill,level,paths:[]};
      group.paths.push(dotPath);
      groups.set(key,group);
    }
    return Array.from(groups, ([key,{fill,level,paths}]) => ({key,fill,level,path:paths.join(' ')}));
  },[geometry,count,colour,effect,cycles]);
  const stripColour = effect==='candle' ? '#FFA750' : colour;
  const uniform = effect==='static' || effect==='pulse' || effect==='breathing' || effect==='candle';
  const uniformLevel = dots[0]?.level ?? 0;
  const spillColour = effect==='ocean' ? '#1878F0' : effect==='rainbow' ? '#8B42F5' : stripColour;
  return <View pointerEvents="none" style={{width:size,height:size*126/260}}>
    <Svg width={size} height={size*126/260} viewBox="0 0 260 126">
      <Path d={stripPath} fill="none" stroke="#26242B" strokeWidth={8}/>
      <Path d={unlit} fill="#77707A" opacity={0.42}/>
    </Svg>
    <Animated.View style={{position:'absolute',left:0,top:0,opacity:powerOpacity}}>
      <Svg width={size} height={size*145/260} viewBox="0 0 260 145">
        {downwardGlow ? <Defs>
          <RadialGradient id={glowId}>
            <Stop offset="0" stopColor={spillColour} stopOpacity={uniform ? 0.48*uniformLevel : 0.25}/>
            <Stop offset="0.55" stopColor={spillColour} stopOpacity={0.18}/>
            <Stop offset="1" stopColor={spillColour} stopOpacity={0}/>
          </RadialGradient>
        </Defs> : null}
        <G opacity={count > 0 ? brightness/100 : 0}>
          {downwardGlow ? <Ellipse cx={130} cy={110} rx={114} ry={33} fill={`url(#${glowId})`}/> : null}
          {uniform && [32,27,22,17,12,8].map((width,index) => <Path key={width} d={stripPath}
            fill="none" stroke={stripColour} strokeWidth={width} opacity={uniformLevel*[0.02,0.04,0.08,0.12,0.25,0.65][index]}/>)}
          {dots.filter(({level}) => level>0.01).map(({key,fill,path,level}) => <G key={key} opacity={level}>
            <Path d={path} fill={fill} stroke={fill} strokeWidth={10} opacity={0.14}/>
            <Path d={path} fill={fill} stroke={fill} strokeWidth={5} opacity={0.55}/>
            <Path d={path} fill="#FFF8F4"/>
          </G>)}
        </G>
      </Svg>
    </Animated.View>
  </View>;
}
