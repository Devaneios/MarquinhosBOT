import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

// Usage: bun apps/bot/scripts/prepare-termo-christmas.ts <directory with image-1.png ... image-9.png>
const source = process.argv[2];
if (!source) throw new Error('Informe o diretório das nove imagens.');
const root = resolve(import.meta.dir, '../../..');
const bot = resolve(root, 'apps/bot/src/resources/images');
const activity = resolve(root, 'apps/activity/public/termo/christmas');
await mkdir(activity, { recursive: true });

type Rect = { left: number; top: number; width: number; height: number };
async function sprite(n: number, rect: Rect, width: number, height: number) {
  return sharp(resolve(source!, `image-${n}.png`))
    .extract(rect)
    .resize(width, height, {
      fit: 'fill',
      kernel: [3, 6, 8].includes(n) ? 'nearest' : 'lanczos3',
    })
    .png({ palette: true, colours: 256, dither: 0 })
    .toBuffer();
}
const pieces: [string, number, Rect, number, number][] = [
  ['corner', 1, { left: 128, top: 128, width: 1792, height: 1792 }, 128, 128],
  ['holly', 2, { left: 128, top: 256, width: 1664, height: 1664 }, 96, 96],
  ['pocket', 3, { left: 160, top: 96, width: 3776, height: 848 }, 1200, 270],
  ['lights', 4, { left: 0, top: 117, width: 5632, height: 470 }, 384, 32],
  ['snow', 5, { left: 170, top: 637, width: 2380, height: 256 }, 512, 55],
  ['tree', 6, { left: 338, top: 234, width: 1274, height: 2236 }, 640, 1120],
  ['desk', 8, { left: 26, top: 156, width: 1378, height: 2340 }, 848, 1440],
  ['bough-left', 9, { left: 102, top: 102, width: 820, height: 820 }, 192, 192],
  [
    'bough-right',
    9,
    { left: 1126, top: 102, width: 820, height: 820 },
    192,
    192,
  ],
  ['snowflake', 9, { left: 102, top: 1126, width: 820, height: 820 }, 96, 96],
  ['garland', 9, { left: 1126, top: 1126, width: 820, height: 820 }, 256, 112],
];
for (const [name, n, rect, width, height] of pieces) {
  const data = await sprite(n, rect, width, height);
  await writeFile(resolve(activity, `${name}.png`), data);
  if (!['desk', 'tree', 'pocket'].includes(name)) {
    await writeFile(resolve(bot, `termo-christmas-${name}.png`), data);
  }
}
for (const [i, metal] of ['silver', 'gold', 'bronze'].entries()) {
  const left = 112 + i * 640;
  // Keep the snow and foot fixed. Only the plain center changes height.
  const height = [52, 72, 40][i];
  const scale = 3;
  const cap = await sprite(
    7,
    { left, top: 512, width: 544, height: 128 },
    144 * scale,
    12 * scale,
  );
  const panel = await sprite(
    7,
    { left: left + 16, top: 974, width: 512, height: 130 },
    136 * scale,
    (height - 18) * scale,
  );
  const base = await sprite(
    7,
    { left, top: 1472, width: 544, height: 64 },
    144 * scale,
    6 * scale,
  );
  await sharp({
    create: {
      width: 144 * scale,
      height: height * scale,
      channels: 4,
      background: '#00000000',
    },
  })
    .composite([
      { input: cap, top: 0, left: 0 },
      { input: panel, top: 12 * scale, left: 4 * scale },
      { input: base, top: (height - 6) * scale, left: 0 },
    ])
    .png()
    .toFile(resolve(bot, `termo-christmas-${metal}.png`));
}

// Optional original crown and avatar frames from the earlier set.
if (await Bun.file(resolve(source, 'image-10.png')).exists()) {
  await writeFile(
    resolve(bot, 'termo-christmas-crown.png'),
    await sprite(
      10,
      { left: 384, top: 597, width: 1280, height: 854 },
      160,
      107,
    ),
  );
}
if (await Bun.file(resolve(source, 'image-11.png')).exists()) {
  for (const [i, metal] of ['gold', 'silver', 'bronze'].entries()) {
    await writeFile(
      resolve(bot, `termo-christmas-${metal}-frame.png`),
      await sprite(
        11,
        { left: 109 + i * 1152, top: 109, width: 934, height: 934 },
        288,
        288,
      ),
    );
  }
}
