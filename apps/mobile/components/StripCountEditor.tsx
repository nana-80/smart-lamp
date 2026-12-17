import { Input, Text, VStack } from 'native-base';
import { SecondaryAction } from './EuphoriaUI';
import { colors } from '../theme';
import { calculateStripCount, validateStripCount, type StripBounds } from '../utils/stripCount';

export const emptyCount = { direct: '', density: '', length: '', measured: false };
type Draft = typeof emptyCount;

export function resolveCount(value: Draft, bounds?: StripBounds) {
  if (!bounds) return null;
  return value.measured ? calculateStripCount(value.density,value.length,bounds) : validateStripCount(value.direct,bounds);
}

export function StripCountEditor({value,change,bounds,busy}: {
  value: Draft; change: (value: Draft) => void; bounds: StripBounds; busy: boolean;
}) {
  const count = resolveCount(value,bounds);
  const field = (key: 'direct'|'density'|'length', label: string) => <>
    <Text color={colors.text}>{label}</Text>
    <Input accessibilityLabel={label} value={value[key]} isDisabled={busy} minH={12} color={colors.text}
      keyboardType={key === 'length' ? 'decimal-pad' : 'number-pad'} maxLength={16}
      onChangeText={text => change({...value,[key]:text.replace(',','.')})}/>
  </>;
  return <VStack space={2}>
    {value.measured ? <>{field('density','LEDs per metre')}{field('length','Length in metres')}</> : field('direct','LED count')}
    <Text color={colors.muted} accessibilityLiveRegion="polite">{count === null ?
      `Enter a whole LED total between ${bounds.min} and ${bounds.max}.` : `Total · ${count} LEDs`}</Text>
    <SecondaryAction label={value.measured ? 'Enter count directly' : 'Calculate from length'} disabled={busy}
      onPress={() => change({...value,measured:!value.measured})}/>
  </VStack>;
}
