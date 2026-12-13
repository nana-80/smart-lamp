import Svg, { Image as SvgImage } from 'react-native-svg';

const artwork = require('../assets/images/pendant_off.png');

export function PendantStem({ size, reach }: { size: number; reach: number }) {
  return <Svg pointerEvents="none" width={size * 50 / 1312} height={reach + size * .10}
    viewBox="575 140 50 180" preserveAspectRatio="none"
    style={{ position: 'absolute', top: -reach, alignSelf: 'center' }}>
    <SvgImage href={artwork} width={1199} height={1312} preserveAspectRatio="none" />
  </Svg>;
}
