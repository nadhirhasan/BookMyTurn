// Public Storage URLs. Shared by the Customer and Business apps (no client or session needed).
/** Public URL of a file in a public Storage bucket (hairstyle photos, salon media). */
export function mediaUrl(bucket: 'hairstyles' | 'branch-media', path: string | null | undefined) {
  if (!path) return null;
  if (/^(https?:|data:)/.test(path)) return path;
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '');
  return base ? `${base}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}` : null;
}
