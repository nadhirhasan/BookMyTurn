// The prototype's bar chart (bars()) and number count-up (data-count), drawn with SVG.
// Bars are steel-light with the highlighted one in teal, over four value gridlines, and grow
// from the baseline (0.6s, cubic-bezier(.2,.8,.2,1), 28ms apart).
import { useEffect, useState } from 'react';
import { Animated, Easing, Text, type StyleProp, type TextStyle } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useMotionPreference } from '@customer/components/RouteMotion';
import { fonts, palette } from '@/theme';

const niceMax = (m: number) => { const p = Math.pow(10, Math.floor(Math.log10(m || 1))); const n = m / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
const short = (v: number) => v >= 1e6 ? `${(v / 1e6).toFixed(v % 1e6 ? 1 : 0)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(Math.round(v));
const grow = Easing.bezier(0.2, 0.8, 0.2, 1);

export function BarChart({ values, labels, label, height = 190, highlight, format = String }: { values: number[]; labels: string[]; label: string; height?: number; highlight?: number; format?: (v: number) => string }) {
  const reduced = useMotionPreference();
  const W = 520, H = height, L = 38, B = 22, T = 8, R = 4;
  const mx = niceMax(Math.max(...values, 1) * 1.04);
  const iw = W - L - R, ih = H - T - B, bw = iw / Math.max(values.length, 1);
  const total = 600 + values.length * 28;
  const [t, setT] = useState(reduced ? total : 0);
  const key = values.join(',');
  useEffect(() => {
    if (reduced) { const id = setTimeout(() => setT(total), 0); return () => clearTimeout(id); }
    const v = new Animated.Value(0);
    const sub = v.addListener(({ value }) => setT(value));
    const a = Animated.timing(v, { toValue: total, duration: total, easing: Easing.linear, useNativeDriver: false });
    a.start();
    return () => { a.stop(); v.removeListener(sub); };
  }, [key, reduced, total]);
  const hi = highlight ?? values.length - 1;
  return <Svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ aspectRatio: W / H }} accessibilityRole="image" accessibilityLabel={`${label}. ${values.map((v, i) => `${labels[i]}: ${format(v)}`).join(', ')}`}>
    {[0, 1, 2, 3, 4].map(i => { const y = T + ih - (ih * i) / 4; return <Line key={`g${i}`} x1={L} x2={W - R} y1={y} y2={y} stroke={palette.line} strokeWidth={1}/>; })}
    {[0, 1, 2, 3, 4].map(i => { const y = T + ih - (ih * i) / 4; return <SvgText key={`y${i}`} x={L - 6} y={y + 3} fill={palette.text2} fontSize={10} fontFamily={fonts.semibold} textAnchor="end">{short((mx * i) / 4)}</SvgText>; })}
    {values.map((v, i) => {
      const p = grow(Math.max(0, Math.min(1, (t - i * 28) / 600)));
      const h = Math.max(1, (ih * v) / mx) * p, w = bw * 0.62, x = L + i * bw + (bw - w) / 2;
      return <Rect key={`b${i}`} x={x} y={T + ih - h} width={w} height={h} rx={4} fill={i === hi ? palette.teal : palette.steelLight}/>;
    })}
    {labels.map((l, i) => { const w = bw * 0.62, x = L + i * bw + (bw - w) / 2; return <SvgText key={`l${i}`} x={x + w / 2} y={H - 6} fill={palette.text2} fontSize={10} fontFamily={fonts.semibold} textAnchor="middle">{l}</SvgText>; })}
  </Svg>;
}

const seen = new Map<string, number>();
/** A figure that counts from its last shown value to the new one (0.7s, ease-out cubic). */
export function CountUp({ id, value, prefix = '', style }: { id: string; value: number; prefix?: string; style?: StyleProp<TextStyle> }) {
  const reduced = useMotionPreference();
  const [shown, setShown] = useState(() => (reduced ? value : seen.get(id) ?? 0));
  useEffect(() => {
    const start = seen.get(id) ?? 0;
    seen.set(id, value);
    if (reduced || start === value) { const t = setTimeout(() => setShown(value), 0); return () => clearTimeout(t); }
    const v = new Animated.Value(0);
    const sub = v.addListener(({ value: p }) => setShown(start + (value - start) * p));
    const a = Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start();
    return () => { a.stop(); v.removeListener(sub); };
  }, [id, value, reduced]);
  return <Text accessibilityLabel={`${prefix}${Math.round(value).toLocaleString('en-US')}`} style={style}>{prefix}{Math.round(shown).toLocaleString('en-US')}</Text>;
}
