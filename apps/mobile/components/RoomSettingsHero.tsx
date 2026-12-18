import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme';

export function RoomSettingsHero({children,centered=false,topInset=0}: {children:ReactNode;centered?:boolean;topInset?:number}) {
  return <View style={[styles.hero,centered && styles.centered,topInset>0 && {minHeight:topInset+230,paddingTop:topInset+55}]}>
    <Image source={require('../assets/images/room-settings-hero.webp')} style={styles.image}
      resizeMode="cover" accessible={false}/>
    <LinearGradient colors={['#14151615','#14151600',colors.background.start]} locations={[0,0.43,1]} style={StyleSheet.absoluteFill}/>
    {children}
  </View>;
}

const styles=StyleSheet.create({
  hero:{minHeight:166,justifyContent:'flex-end',padding:14,marginHorizontal:-20,overflow:'hidden'},
  image:{position:'absolute',top:0,left:0,width:'100%',height:'100%'},
  centered:{alignItems:'center',minHeight:182},
});
