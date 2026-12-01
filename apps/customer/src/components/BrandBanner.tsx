import { Text, View } from 'react-native';
import { BrandMark, Gradient } from './kit';
import { brand, colors, fonts, palette, type } from '@/theme';
/** Teal hero (`.hello`) with the Groomio mark, used on sign-in screens. */
export function BrandBanner({subtitle=brand.tagline}:{subtitle?:string}) {
 return <Gradient from={palette.tealDark} to={palette.teal} radius={22} style={{padding:20,gap:12,alignItems:'center'}}>
  <View pointerEvents="none" style={{position:'absolute',right:-40,top:-40,width:150,height:150,borderRadius:75,backgroundColor:'rgba(255,255,255,0.08)'}}/>
  <View style={{borderRadius:16,borderWidth:2,borderColor:'rgba(255,255,255,0.35)'}}><BrandMark size={56}/></View>
  <Text style={{fontFamily:fonts.headBold,fontSize:26,lineHeight:32,letterSpacing:0.5,color:colors.onAction}}>{brand.name}</Text>
  <Text style={[type.body,{color:colors.onBrandMuted,textAlign:'center',maxWidth:280}]}>{subtitle}</Text>
 </Gradient>;
}
