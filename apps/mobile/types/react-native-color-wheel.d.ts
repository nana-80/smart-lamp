declare module 'react-native-color-wheel' {
  import { Component } from 'react';
  import { ViewStyle } from 'react-native';

  interface ColorWheelProps {
    initialColor?: string;
    onColorChange?: (color: string) => void;
    style?: ViewStyle;
    thumbSize?: number;
  }

  export default class ColorWheel extends Component<ColorWheelProps> {}
}
