import { Platform, StyleSheet, type TextStyle } from 'react-native';
// Headings balance their lines like the prototype (`text-wrap: balance`); browsers only.
const balance = (Platform.OS === 'web' ? { textWrap: 'balance' } : {}) as TextStyle;
// Groomio design system, shared by the Customer and Business apps.
// Values follow the approved prototype: teal actions, steel secondary text, cool white surfaces.
export const palette = {
 teal:'#069494',tealDark:'#047575',tealLight:'#DDF3F1',tealHover:'#C9EBE7',tealBorder:'#BFE5E1',tealBright:'#2BB5AB',
 steel:'#607D8B',steelLight:'#CFD8DC',
 bg:'#F7FAFA',white:'#FFFFFF',text:'#24343A',text2:'#718096',line:'#E1EAEC',
 ok:'#2E9E6B',okInk:'#1E7A50',okSoft:'#E2F5EC',okBorder:'#B9E2CC',
 warn:'#B9770E',warnDot:'#E0A030',warnSoft:'#FBEFD6',
 bad:'#D2504B',badInk:'#B03A35',badSoft:'#FBE5E3',badHover:'#F6D2CF',
 grey:'#ECF0F2',skeleton:'#ECF2F3',skeletonShine:'#F6FAFA',
 simSoft:'#FFF4D6',simInk:'#8A5A00',noteSoft:'#FFF8E5',noteBorder:'#F1DFAE',noteInk:'#7A5200',
 turnFrom:'#0A8F6A',turnTo:'#0FB08A',star:'#E0A030',
 overlay:'rgba(36,52,58,0.5)',
} as const;
// Semantic names used across both apps. Older keys stay mapped so every screen keeps one source.
export const colors = {
 background:palette.bg,card:palette.white,surface:palette.white,raised:palette.tealLight,canvas:palette.bg,
 text:palette.text,muted:palette.text2,steel:palette.steel,steelLight:palette.steelLight,
 action:palette.teal,actionDark:palette.tealDark,actionSoft:palette.tealLight,onAction:palette.white,
 border:palette.line,divider:palette.line,brandSoft:palette.tealLight,brandOverlay:'#FFFFFF33',onBrandMuted:'#FFFFFFD9',
 green:palette.okInk,mint:palette.okSoft,positive:palette.ok,positiveSoft:palette.okSoft,
 amber:palette.warn,butter:palette.warnSoft,pending:palette.warn,pendingSoft:palette.warnSoft,
 error:palette.badInk,errorSurface:palette.badSoft,danger:palette.badInk,dangerSoft:palette.badSoft,
 ticket:palette.tealDark,ticketInk:palette.white,ticketMuted:'#FFFFFFBF',ticketDivider:'#FFFFFF59',
 photoScrim:'#24343A80',onPhoto:palette.white,scrim:palette.overlay,star:palette.star,
};
export const fonts={
 regular:'Manrope_400Regular',medium:'Manrope_500Medium',semibold:'Manrope_600SemiBold',bold:'Manrope_700Bold',extrabold:'Manrope_800ExtraBold',
 head:'Sora_600SemiBold',headMedium:'Sora_500Medium',headBold:'Sora_700Bold',
};
export const layout={maxWidth:480,gutter:16,radius:{card:18,button:12,small:10,input:12,chip:99,sheet:22,hero:22}};
export const motion={page:280,sheet:320,press:120,release:180,enter:350};
export const shadows={card:'0 1px 2px rgba(36,52,58,0.05), 0 8px 24px rgba(36,52,58,0.07)',lift:'0 10px 28px rgba(6,148,148,0.14)',cta:'0 10px 24px rgba(6,148,148,0.35)',toast:'0 12px 30px rgba(0,0,0,0.2)',seg:'0 2px 8px rgba(6,148,148,0.35)'};
// flexShrink lets text in a row wrap on iOS and Android instead of running past the screen edge.
export const type=StyleSheet.create({
 title:{flexShrink:1,fontFamily:fonts.headBold,fontSize:22,lineHeight:27,color:colors.text,...balance},
 hero:{flexShrink:1,fontFamily:fonts.headBold,fontSize:21,lineHeight:26,color:colors.onAction,...balance},
 section:{flexShrink:1,fontFamily:fonts.headBold,fontSize:18,lineHeight:22,color:colors.text,...balance},
 h3:{flexShrink:1,fontFamily:fonts.headBold,fontSize:15,lineHeight:19,color:colors.text,...balance},
 h4:{flexShrink:1,fontFamily:fonts.headBold,fontSize:13,lineHeight:16,color:colors.text,...balance},
 body:{flexShrink:1,fontFamily:fonts.medium,fontSize:14,lineHeight:21,color:colors.text},
 label:{flexShrink:1,fontFamily:fonts.bold,fontSize:14,lineHeight:20,color:colors.text},
 small:{flexShrink:1,fontFamily:fonts.medium,fontSize:12,lineHeight:18,color:colors.muted},
 caption:{flexShrink:1,fontFamily:fonts.medium,fontSize:11,lineHeight:16,color:colors.muted},
 eyebrow:{flexShrink:1,fontFamily:fonts.extrabold,fontSize:10.5,lineHeight:14,letterSpacing:0.95,textTransform:'uppercase',color:colors.steel},
 fieldLabel:{flexShrink:1,fontFamily:fonts.extrabold,fontSize:11.5,lineHeight:15,letterSpacing:0.35,color:colors.steel},
 button:{flexShrink:1,fontFamily:fonts.extrabold,fontSize:13.5,lineHeight:18},
 pill:{flexShrink:1,fontFamily:fonts.extrabold,fontSize:11,lineHeight:15},
 brand:{flexShrink:1,fontFamily:fonts.headBold,fontSize:15,letterSpacing:0.9,color:colors.actionDark},
});
export const brand={name:'Groomio',tagline:'Convenience Redefined.',business:'Groomio Business'};
