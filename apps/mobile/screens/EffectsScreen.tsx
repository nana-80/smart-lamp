import React from 'react';
import { Text, VStack } from 'native-base';
import { Card, Screen } from '../components/EuphoriaUI';
import { colors } from '../theme';

export default function EffectsScreen() {
  return <Screen title="Effects" back>
    <Text color={colors.muted}>A little movement, when you want it.</Text>
    <Card><VStack space={2}><Text color={colors.text} fontSize="lg">Static</Text><Text color={colors.muted}>A steady colour for your space.</Text></VStack></Card>
    <Card><VStack space={2}><Text color={colors.text} fontSize="lg">Pulse</Text><Text color={colors.muted}>A gentle rise and fall in brightness.</Text></VStack></Card>
    <Text color={colors.muted}>Effects can be changed when your light is securely connected.</Text>
  </Screen>;
}

