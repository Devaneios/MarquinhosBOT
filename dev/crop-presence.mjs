// node dev/crop-presence.mjs path/to/sheet.jpeg [output-directory]
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Reuse the workspace's existing Sharp installation for this offline tool.
const sharp = createRequire(
  new URL('../apps/bot/package.json', import.meta.url),
)('sharp');
const rows = [
  [
    'battleship',
    'bingo-speed',
    'blackjack',
    'boggle-word-race',
    'cards',
    'checkers',
    'connect-four',
  ],
  [
    'dominoes-block',
    'hangman',
    'minesweeper-versus',
    'pong',
    'rock-paper-scissors',
    'slots',
    'snake-game',
  ],
  [
    'tic-tac-toe',
    'tower-unstable',
    'trivia-quiz',
    'word-chain',
    'word-search-race',
    'wordle-race',
    'wordle',
  ],
];
const [
  ,
  ,
  source,
  output = fileURLToPath(
    new URL('../apps/activity/public/presence/', import.meta.url),
  ),
] = process.argv;
if (!source)
  throw new Error(
    'Usage: node dev/crop-presence.mjs sheet.jpeg [output-directory]',
  );
const sheet = sharp(source).toColourspace('srgb').ensureAlpha();
const { width, height } = await sheet.metadata();
if (Math.abs(width / 7 - height / 3) > 1)
  throw new Error('Expected a 7 × 3 sheet of square cells');

async function crop(column, row, name) {
  // Round absolute boundaries so fractional cell widths never accumulate.
  const left = Math.round((column * width) / 7);
  const top = Math.round((row * height) / 3);
  const w = Math.round(((column + 1) * width) / 7) - left;
  const h = Math.round(((row + 1) * height) / 3) - top;
  const pixels = await sheet
    .clone()
    .extract({ left, top, width: w, height: h })
    .raw()
    .toBuffer();
  const mask = new Uint8Array(w * h);
  let count = 0;
  for (let p = 0; p < mask.length; p++) {
    const i = p * 4;
    // JPEG shifts the key color, especially around the edges.
    const magenta = Math.min(pixels[i], pixels[i + 2]) - pixels[i + 1];
    if (magenta > 105 || !pixels[i + 3]) {
      pixels.fill(0, i, i + 4);
    } else {
      mask[p] = 1;
      count++;
      if (p < w || p >= mask.length - w || p % w === 0 || p % w === w - 1) {
        throw new Error(name + ' touches the crop boundary');
      }
    }
  }
  if (count < mask.length * 0.35) throw new Error('Incomplete icon: ' + name);

  // Replace JPEG color bleed along the rim with a nearby interior sample.
  const original = Buffer.from(pixels);
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p]) continue;
    const x = p % w;
    const y = Math.floor(p / w);
    const dx = Math.sign(w / 2 - x);
    const dy = Math.sign(h / 2 - y);
    for (let step = 1; step <= 3; step++) {
      if (
        !mask[p - step * dx] ||
        !mask[p - step * dy * w] ||
        !mask[p - step * (dx + dy * w)]
      ) {
        const sample = p + 4 * (dx + dy * w);
        if (mask[sample])
          original.copy(pixels, p * 4, sample * 4, sample * 4 + 3);
        break;
      }
    }
  }
  return sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
    .resize(1024, 1024, { fit: 'fill', kernel: 'nearest' })
    .png()
    .toBuffer();
}

// Validate and encode the whole sheet before overwriting any icons.
const icons = new Map();
for (const [row, names] of rows.entries()) {
  for (const [column, name] of names.entries()) {
    icons.set(name, await crop(column, row, name));
  }
}
await mkdir(output, { recursive: true });
for (const [name, png] of icons)
  await writeFile(join(output, name + '.png'), png);
console.log('Saved', icons.size, 'icons in', output);
