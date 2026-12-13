import { Image, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useColourPickerGesture } from '../hooks/useColourPickerGesture';
import { colourFromPoint, hexFromHsv, hsvFromHex, pointFromColour } from '../utils/pickerColour';

const artwork = require('react-native-wheel-color-picker/assets/graphics/ui/color-wheel.png');

export function ColourWheel({size,colour,disabled,syncFailed=false,onChange}: {
  size: number; colour: string; disabled: boolean; syncFailed?: boolean; onChange: (value: string,final: boolean) => void;
}) {
  const {gesture,thumb} = useColourPickerGesture({size,colour,disabled,syncFailed,radius:0.5,
    fromPoint:colourFromPoint,toPoint:pointFromColour,onChange});

  return <GestureDetector gesture={gesture}>
    <View accessible accessibilityRole="adjustable" accessibilityLabel="Colour wheel"
      accessibilityState={{disabled}} accessibilityValue={{text:colour}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]}
      onAccessibilityAction={event => {
        if(disabled)return;
        const {hue,saturation,value}=hsvFromHex(colour);
        const step=event.nativeEvent.actionName==='increment' ? 0.2 : -0.2;
        onChange(hexFromHsv((hue+6+step)%6,saturation||1,value||1),true);
      }}
      style={{width:size,height:size}}>
      <Image pointerEvents="none" source={artwork} style={{width:size,height:size}}/>
      <Animated.View pointerEvents="none" style={[{position:'absolute',left:size/2-13,top:size/2-13,width:26,height:26,
        borderRadius:13,borderWidth:2,borderColor:'white'},thumb]}/>
    </View>
  </GestureDetector>;
}
