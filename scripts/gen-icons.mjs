/**
 * Draws the app icons: a white spade on a blue chip.
 * Run with `node scripts/gen-icons.mjs`; the results are committed in /public.
 */
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const SPADE =
  'M12 1.5c4 4.7 9.7 7.7 9.7 12.3 0 2.8-2 4.7-4.5 4.7-1.5 0-2.9-.7-3.8-1.9.2 2.2 1 3.9 2.7 5.9H7.9c1.7-2 2.5-3.7 2.7-5.9-.9 1.2-2.3 1.9-3.8 1.9-2.5 0-4.5-1.9-4.5-4.7C2.3 9.2 8 6.2 12 1.5Z';

/** `corner` rounds the tile; phones round it themselves, so they get 0. */
const icon = (corner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${corner}" fill="#173F86"/>
  <circle cx="256" cy="256" r="176" fill="none" stroke="#FFC72E" stroke-width="34" stroke-dasharray="69.1 69.1"/>
  <circle cx="256" cy="256" r="138" fill="#0F2C62"/>
  <path transform="translate(154 150) scale(8.5)" fill="#fff" d="${SPADE}"/>
</svg>
`;

const png = (size, corner, file) =>
  sharp(Buffer.from(icon(corner)), { density: 300 })
    .resize(size, size)
    .png()
    .toFile(`public/${file}`);

await Promise.all([
  writeFile('public/favicon.svg', icon(112)),
  png(32, 112, 'favicon-32.png'),
  png(180, 0, 'apple-icon.png'),
  png(192, 0, 'icon-192.png'),
  png(512, 0, 'icon-512.png'),
]);
console.log('Icons written to /public');
