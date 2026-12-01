// Uploads supabase/seed/hairstyles/images/* to the public "hairstyles" Storage bucket.
// Needs the project URL and service-role key in the environment (never commit the key):
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node supabase/seed/upload-hairstyles.mjs
// Re-running is safe: existing files are overwritten.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
  process.exit(1);
}
const dir = join(dirname(fileURLToPath(import.meta.url)), 'hairstyles', 'images');
const files = readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
let done = 0;
let failed = 0;
const queue = [...files];
async function worker() {
  for (let f = queue.shift(); f; f = queue.shift()) {
    const type = f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    const res = await fetch(`${url}/storage/v1/object/hairstyles/${encodeURIComponent(f)}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, apikey: key, 'content-type': type, 'x-upsert': 'true', 'cache-control': 'max-age=604800' },
      body: readFileSync(join(dir, f)),
    });
    if (res.ok) done += 1;
    else {
      failed += 1;
      console.error(`${f}: ${res.status} ${(await res.text()).slice(0, 120)}`);
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log(`Uploaded ${done} of ${files.length} images${failed ? `, ${failed} failed` : ''}.`);
process.exit(failed ? 1 : 0);
