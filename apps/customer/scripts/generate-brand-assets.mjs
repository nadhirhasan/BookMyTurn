// Builds every Groomio app/brand image from the two supplied logos in /logos.
// Run with `npm run assets --workspace=@bookmyturn/customer` after replacing a logo.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const Jimp = require('jimp-compact');
const root = fileURLToPath(new URL('../../../', import.meta.url));
const out = name => fileURLToPath(new URL(`../assets/${name}`, import.meta.url));
const TEAL = { r: 2, g: 134, b: 142 }; // background of logos/logo.jpeg

const icon = await Jimp.read(`${root}logos/logo.jpeg`);
const wordmark = await Jimp.read(`${root}logos/logo_.jpeg`);

// The supplied icon is a rounded teal tile (corner radius ≈ 20%) on black. Stores apply
// their own mask, so crop inside the rounded corners for a clean full-bleed square:
// measured: clean teal starts ~105 px (8.4%) in along each diagonal of the 1254 px source.
const inset = Math.round(icon.bitmap.width * 0.09);
const square = icon.clone().crop(inset, inset, icon.bitmap.width - inset * 2, icon.bitmap.height - inset * 2);
await square.clone().resize(1024, 1024).writeAsync(out('icon.png'));
await square.clone().resize(64, 64).writeAsync(out('favicon.png'));

// White mark on transparency: alpha follows how far each pixel moved from teal to white.
const mark = square.clone();
mark.scan(0, 0, mark.bitmap.width, mark.bitmap.height, function (x, y, i) {
  const d = this.bitmap.data;
  const t = Math.max(0, Math.min(1, (d[i] - TEAL.r) / (255 - TEAL.r)));
  d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(t * 255);
});
mark.autocrop({ tolerance: 0.0002, cropOnlyFrames: false });
await mark.clone().contain(512, 512).writeAsync(out('brand/mark-white.png'));

// Android adaptive foreground: the mark inside the 66% safe zone.
const adaptive = new Jimp(1024, 1024, 0x00000000);
adaptive.composite(mark.clone().contain(560, 560), 232, 232);
await adaptive.writeAsync(out('adaptive-icon.png'));

// Wordmark on transparency: un-composite from the white background.
wordmark.scan(0, 0, wordmark.bitmap.width, wordmark.bitmap.height, function (x, y, i) {
  const d = this.bitmap.data;
  const alpha = 1 - Math.min(d[i], d[i + 1], d[i + 2]) / 255;
  if (alpha < 0.03) { d[i + 3] = 0; return; }
  for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round((d[i + c] - 255 * (1 - alpha)) / alpha)));
  d[i + 3] = Math.round(alpha * 255);
});
wordmark.autocrop({ tolerance: 0.0002, cropOnlyFrames: false });
await wordmark.clone().resize(1200, Jimp.AUTO).writeAsync(out('brand/wordmark.png'));

console.log('Generated icon, favicon, adaptive icon, white mark and wordmark from /logos.');
