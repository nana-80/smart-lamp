import React from 'react';
import { Image } from 'react-native';

/** Original product artwork; decorative and independent of device state. */
export function ProductIllustration({ strip = false, size = 180 }: { strip?: boolean; size?: number }) {
  return <Image source={strip ? require('../assets/images/euphoria-strip.png') : require('../assets/images/euphoria-pendant.png')}
    style={{ width:size, height:size }} resizeMode="contain" accessible={false} />;
}

