import { Redirect, useLocalSearchParams } from 'expo-router';

// Printed branch QR codes link here. They open the salon page only; joining and arrival
// verification follow the normal rules.
export default function SalonQr() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <Redirect href={{ pathname: '/salon/[slug]', params: { slug: String(slug ?? '') } }}/>;
}
