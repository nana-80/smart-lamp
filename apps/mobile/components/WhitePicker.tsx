import { View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useColourPickerGesture } from '../hooks/useColourPickerGesture';
import { pointFromWhite, wheelPoint, whiteFromPoint } from '../utils/pickerColour';

/** Position is two-dimensional; the horizontal axis approximates warm-to-cool RGB. */
export function WhitePicker({size,colour,disabled,syncFailed=false,onChange}: {
  size: number; colour: string; disabled: boolean; syncFailed?: boolean; onChange: (value: string,final: boolean) => void;
}) {
  const {gesture,thumb} = useColourPickerGesture({size,colour,disabled,syncFailed,radius:0.45,filledThumb:false,
    fromPoint:whiteFromPoint,toPoint:pointFromWhite,onChange});
  const {x}=pointFromWhite(colour);
  const percentage=Math.round((x+0.45)/0.9*100);

  return <GestureDetector gesture={gesture}>
    <View accessible accessibilityRole="adjustable" accessibilityLabel="Approximate white tone"
      accessibilityState={{disabled}} accessibilityValue={{min:0,max:100,now:percentage,text:percentage+' percent toward cool white'}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]}
      onAccessibilityAction={event => {
        if(disabled)return;
        const step=event.nativeEvent.actionName==='increment' ? 0.09 : -0.09;
        onChange(whiteFromPoint(wheelPoint(x+step,0,0.45)),true);
      }}
      style={{width:size,height:size}}>
      <Svg pointerEvents="none" width={size} height={size}>
        <Defs><LinearGradient id="whiteTone" x1="0" x2="1" y1="0" y2="0">
          <Stop offset="0" stopColor="#FFB66D"/><Stop offset="0.5" stopColor="#FFF0DC"/><Stop offset="1" stopColor="#C7DEFF"/>
        </LinearGradient></Defs>
        <Circle cx={size/2} cy={size/2} r={size/2} fill="url(#whiteTone)"/>
      </Svg>
      <Animated.View pointerEvents="none" style={[{position:'absolute',left:size/2-11.5,top:size/2-11.5,width:23,height:23,
        borderRadius:12,borderWidth:3,borderColor:'white'},thumb]}/>
    </View>
  </GestureDetector>;
}
