// Google Maps directions to a branch: the salon's own https map link, otherwise its address.
export function mapsUrl(salon: { mapUrl: string | null; business?: string; branch?: string; name?: string; address: string }) {
  if (salon.mapUrl && /^https:\/\//.test(salon.mapUrl)) return salon.mapUrl;
  const label = salon.business && salon.branch ? `${salon.business} ${salon.branch}` : salon.name ?? '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${label}, ${salon.address}`)}`;
}
export const telUrl = (phone: string) => `tel:${phone.replace(/\s/g, '')}`;
