import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

const palette = [
  {name:'Sunset',color:'#FF9545'},{name:'Lavender',color:'#B65BFF'},{name:'Ocean',color:'#299DFA'},
  {name:'Rose',color:'#F14981'},{name:'Forest',color:'#43D687'},{name:'Amber',color:'#FFC36A'},
];

export function LightPalette({colour,disabled,onChange}: {colour:string;disabled:boolean;onChange:(value:string,final:boolean)=>void}) {
  return <View style={styles.grid}>{palette.map(item=><Pressable key={item.name} accessibilityRole="button"
    accessibilityLabel={item.name+' palette'} accessibilityState={{selected:colour===item.color,disabled}}
    disabled={disabled} onPress={()=>onChange(item.color,true)} style={[styles.tile,colour===item.color && styles.selected]}>
    <View style={[styles.dot,{backgroundColor:item.color}]}/><Text style={styles.label}>{item.name}</Text>
  </Pressable>)}</View>;
}

const styles=StyleSheet.create({
  grid:{width:'100%',maxWidth:360,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6},
  tile:{width:'31%',height:80,borderRadius:10,backgroundColor:colors.card,borderWidth:1,borderColor:'#665947',alignItems:'center',justifyContent:'center',gap:3},
  selected:{borderColor:colors.neon.primary},dot:{width:36,height:36,borderRadius:18},label:{fontSize:11,color:colors.text},
});
