import type { WordleAchievementStatus } from '@marquinhos/contracts/wordle';
import { resourcePath } from '@marquinhos/utils/resources';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { readFile } from 'node:fs/promises';

type CollageAchievement = Pick<
  WordleAchievementStatus,
  'id' | 'name' | 'icon' | 'rarity' | 'rewardXp'
>;

const RARITIES = {
  common: { label: 'COMUM', color: '#a6a6a8' },
  rare: { label: 'RARA', color: '#5facfb' },
  epic: { label: 'ÉPICA', color: '#e5484d' },
  legendary: { label: 'LENDÁRIA', color: '#ffb000' },
} as const;

let fontsLoaded = false;
function registerFonts() {
  if (fontsLoaded) return;
  GlobalFonts.registerFromPath(
    resourcePath('fonts', 'Inter.ttf'),
    'AchievementInter',
  );
  GlobalFonts.registerFromPath(
    resourcePath('fonts', 'PressStart2P.ttf'),
    'AchievementPixel',
  );
  fontsLoaded = true;
}

async function readEmblem(icon: string) {
  const match = /^\/achievements\/([a-z0-9_]+\.png)$/.exec(icon);
  if (!match?.[1]) return null;
  const filename = match[1];
  try {
    return await loadImage(
      await readFile(resourcePath('achievements', filename)),
    );
  } catch {
    // Source checkouts share Activity's generated art; release builds package it.
    try {
      return await loadImage(
        await readFile(
          new URL(
            `../../../../activity/public/achievements/${filename}`,
            import.meta.url,
          ),
        ),
      );
    } catch {
      return null;
    }
  }
}

function seedFor(id: string) {
  let seed = 0;
  for (const char of id)
    seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  return seed;
}

/**
 * Renders every supplied unlock as a readable sticker in one deterministic PNG.
 * The caller must supply only achievements attributable to the announced win.
 * Missing or non-local artwork uses a neutral fallback; no remote URL is loaded.
 * Throws for an empty collection, which must not produce an achievement embed.
 */
export async function buildTermoAchievementCollage(
  achievements: readonly CollageAchievement[],
): Promise<Buffer> {
  if (achievements.length === 0)
    throw new RangeError('An achievement collage requires an unlock');
  registerFonts();

  const width = 720;
  const columns = achievements.length === 1 ? 1 : 2;
  const cellWidth = (width - 48) / columns;
  const measure = createCanvas(1, 1).getContext('2d');
  measure.font = '600 23px AchievementInter';

  function wrap(text: string, available: number) {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/u)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure.measureText(candidate).width <= available) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const char of word) {
        if (measure.measureText(line + char).width > available && line) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  const cards = achievements.map((achievement, index) => {
    const seed = seedFor(achievement.id);
    const cardWidth = columns === 1 ? 510 : 286 + (seed % 4) * 10;
    const lines = wrap(achievement.name, cardWidth - 114);
    const height = Math.max(150, lines.length * 29 + 106);
    const angle =
      ((seed % 6) + 3) * (index % 2 === 0 ? -1 : 1) * (Math.PI / 180);
    return {
      achievement,
      lines,
      width: cardWidth,
      height,
      angle,
      shift: (seed % 11) - 5,
      row: Math.floor(index / columns),
      column: index % columns,
      envelope:
        Math.abs(Math.cos(angle) * height) +
        Math.abs(Math.sin(angle) * cardWidth),
    };
  });
  const rowHeights: number[] = [];
  for (const card of cards)
    rowHeights[card.row] = Math.max(rowHeights[card.row] ?? 0, card.envelope);
  const height = Math.ceil(
    112 + rowHeights.reduce((sum, row) => sum + row + 20, 0),
  );
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#19181b';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#393025';
  for (let y = 12; y < height; y += 20)
    for (let x = 12; x < width; x += 20) ctx.fillRect(x, y, 1, 1);
  ctx.fillStyle = '#ffcf70';
  ctx.font = '16px AchievementPixel';
  ctx.fillText('CONQUISTAS DA PARTIDA', 28, 40);

  const art = await Promise.all(
    cards.map((card) => readEmblem(card.achievement.icon)),
  );
  let rowTop = 77;
  for (const [index, card] of cards.entries()) {
    if (card.column === 0 && card.row > 0)
      rowTop += (rowHeights[card.row - 1] ?? 0) + 20;
    const { color, label } = RARITIES[card.achievement.rarity];
    const x = 24 + cellWidth * (card.column + 0.5) + card.shift;
    const y = rowTop + (rowHeights[card.row] ?? card.height) / 2 + card.shift;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(card.angle);
    const left = -card.width / 2;
    const top = -card.height / 2;
    ctx.fillStyle = '#08080a';
    ctx.fillRect(left + 6, top + 8, card.width, card.height);
    ctx.fillStyle = color;
    ctx.fillRect(left, top, card.width, card.height);
    ctx.fillStyle = index % 3 === 0 ? '#302920' : '#262629';
    ctx.fillRect(left + 4, top + 4, card.width - 8, card.height - 8);
    ctx.fillStyle = '#a99c7b';
    ctx.fillRect(-26, top - 5, 52, 13);
    ctx.imageSmoothingEnabled = false;
    const image = art[index];
    if (image) ctx.drawImage(image, left + 19, top + 28, 64, 64);
    else {
      ctx.fillStyle = '#414044';
      ctx.fillRect(left + 19, top + 28, 64, 64);
      ctx.fillStyle = '#d4d0c6';
      ctx.font = '28px AchievementPixel';
      ctx.fillText('?', left + 37, top + 73);
    }
    ctx.fillStyle = '#f2eee6';
    ctx.font = '600 23px AchievementInter';
    card.lines.forEach((line, at) =>
      ctx.fillText(line, left + 96, top + 41 + at * 29),
    );
    const metaY = top + 57 + card.lines.length * 29;
    ctx.fillStyle = color;
    ctx.font = '600 14px AchievementInter';
    ctx.fillText(label, left + 96, metaY);
    ctx.fillStyle = '#ffcd70';
    ctx.fillText(`+${card.achievement.rewardXp} XP`, left + 96, metaY + 22);
    ctx.restore();
  }
  return canvas.toBuffer('image/png');
}
