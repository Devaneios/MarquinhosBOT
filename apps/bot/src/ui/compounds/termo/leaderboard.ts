import { resourcePath } from '@marquinhos/utils/resources';
import { Box, Column, Image, Row, Style, Text } from '@meonode/canvas';
import { readFileSync } from 'fs';
import { defaultTheme, type Theme } from '../../theme';
import type { CanvasNode } from '../../types';

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'all-time';

export type DailyEntry = {
  rank: number;
  displayName: string;
  streak?: number;
  attempts: number;
  solved: boolean;
  avatar?: Buffer;
  showcase?: string[];
};

export type RankedEntry = {
  rank: number;
  displayName: string;
  avgScore: number;
  totalDays: number;
  avatar?: Buffer;
  showcase?: string[];
};

type Entry = DailyEntry | RankedEntry;

type PodiumGroup = {
  rank: number;
  members: Entry[];
};

const PERIOD_LABELS: Record<LeaderboardPeriod, string> = {
  daily: 'Hoje',
  weekly: 'Esta Semana',
  monthly: 'Este Mês',
  'all-time': 'Histórico',
};

function termoSprite(name: string) {
  return (
    `data:image/png;base64,${ 
    readFileSync(resourcePath('images', `termo-${  name  }.png`)).toString(
      'base64',
    )}`
  );
}
const crown = termoSprite('crown');
const STREAK_COLOR = '#FFA94D';
const RETRO_PURPLE = '#C77DFF';
const RETRO_FONT = 'Press Start 2P';

const PODIUM_STYLES = [
  { name: 'gold', metal: '#F6D365', frameSize: 72, height: 72, rankSize: 23 },
  { name: 'silver', metal: '#DADFE8', frameSize: 60, height: 52, rankSize: 18 },
  { name: 'bronze', metal: '#E69A63', frameSize: 60, height: 40, rankSize: 16 },
].map((style) => ({
  ...style,
  frame: termoSprite(`${style.name  }-frame`),
  platform: termoSprite(style.name),
}));

const LOGO_DATA_URL = termoSprite('mascot');
const leaderboardTheme: Theme = {
  ...defaultTheme,
  colors: {
    ...defaultTheme.colors,
    bg: '#14141E',
    surface: '#202033',
    card: '#202033',
    border: '#443756',
    textPrimary: '#F0EBE5',
    textMuted: '#A39BAD',
    accent: '#91CE87',
  },
};
const FIRE_SVG_DATA_URL = `data:image/svg+xml;base64,${readFileSync(
  resourcePath('images', 'Fogo.svg'),
).toString('base64')}`;

function hexToRgba(hex: string, alpha: number): string {
  const cleanHex = hex.replace('#', '');
  const r = parseInt(cleanHex.slice(0, 2), 16);
  const g = parseInt(cleanHex.slice(2, 4), 16);
  const b = parseInt(cleanHex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isDailyEntry(e: Entry): e is DailyEntry {
  return 'solved' in e;
}

function truncateName(name: string, max: number = 12): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function groupLabel(members: Entry[]): string {
  if (members.length === 1) {
    return truncateName(members[0].displayName);
  }
  if (members.length === 2) {
    return `${truncateName(members[0].displayName, 7)} & ${truncateName(
      members[1].displayName,
      7,
    )}`;
  }
  return `${truncateName(members[0].displayName, 9)} +${members.length - 1}`;
}

function splitPodium(entries: Entry[]): {
  groups: PodiumGroup[];
  rest: Entry[];
} {
  const groups: PodiumGroup[] = [];
  const rest: Entry[] = [];
  for (const entry of entries) {
    const group = groups.find((g) => g.rank === entry.rank);
    if (group) {
      group.members.push(entry);
    } else if (groups.length < 3) {
      groups.push({ rank: entry.rank, members: [entry] });
    } else {
      rest.push(entry);
    }
  }
  return { groups, rest };
}

function pixelSafe(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/—/g, '-');
}

function pixelText(
  text: string,
  size: number,
  color: string,
  extra?: Record<string, unknown>,
): CanvasNode {
  return Text(pixelSafe(text), {
    fontFamily: RETRO_FONT,
    fontSize: size,
    color,
    ...extra,
  });
}

function avatarSquare(
  name: string,
  buffer: Buffer | undefined,
  options: {
    size: number;
    ringWidth: number;
    ringColor: string;

    label?: string;
  },
  theme: Theme,
): CanvasNode {
  const { size, ringWidth, ringColor, label } = options;
  const outer = size + ringWidth * 2;
  const fallback = label ?? (name.charAt(0).toUpperCase() || '?');

  return Box({
    width: outer,
    height: outer,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.card,
    border: ringWidth,
    borderColor: ringColor,
    justifyContent: Style.Justify.Center,
    alignItems: Style.Align.Center,
    children: [
      buffer
        ? Image({
            src: `data:image/png;base64,${buffer.toString('base64')}`,
            width: size,
            height: size,
            borderRadius: Math.max(theme.radii.sm - ringWidth, 0),
            objectFit: 'cover',
          })
        : pixelText(fallback, Math.max(Math.floor(size * 0.3), 8), ringColor),
    ],
  });
}

const TIE_BADGE_SIZE = 20;
function groupAvatars(
  members: Entry[],
  position: number,
  theme: Theme,
): CanvasNode {
  const { frame, frameSize, metal } = PODIUM_STYLES[position];
  const children: CanvasNode[] = [
    avatarSquare(
      members[0].displayName,
      members[0].avatar,
      { size: frameSize - 12, ringWidth: 0, ringColor: metal },
      theme,
    ),
    Box({
      positionType: Style.PositionType.Absolute,
      position: { Top: 0, Left: 0 },
      children: [Image({ src: frame, width: frameSize, height: frameSize })],
    }),
  ];
  if (position === 0) {
    children.push(
      Box({
        positionType: Style.PositionType.Absolute,
        position: { Top: -22, Left: -21 },
        zIndex: 1,
        children: [Image({ src: crown, width: 40, height: 40 })],
      }),
    );
  }
  if (members.length > 1) {
    children.push(
      Box({
        positionType: Style.PositionType.Absolute,
        position: { Top: -4, Right: -10 },
        minWidth: TIE_BADGE_SIZE,
        height: TIE_BADGE_SIZE,
        borderRadius: TIE_BADGE_SIZE / 2,
        backgroundColor: metal,
        border: 2,
        borderColor: '#0a0a0b',
        padding: { Horizontal: 4 },
        justifyContent: Style.Justify.Center,
        alignItems: Style.Align.Center,
        zIndex: 1,
        children: [pixelText(`+${members.length - 1}`, 7, '#0a0a0b')],
      }),
    );
  }

  return Box({
    width: frameSize,
    height: frameSize,
    justifyContent: Style.Justify.Center,
    alignItems: Style.Align.Center,
    children,
  });
}

function retroDivider(): CanvasNode {
  return Box({
    width: '100%',
    border: { Top: 2 },
    borderColor: '#443756',
    borderStyle: Style.Border.Dashed,
  });
}

function retroHeader(period: LeaderboardPeriod, theme: Theme): CanvasNode {
  return Column({
    width: '100%',
    gap: theme.spacing.sm,
    children: [
      Row({
        width: '100%',
        justifyContent: Style.Justify.SpaceBetween,
        alignItems: Style.Align.Center,
        children: [
          pixelText('> TERMINHOS', 16, theme.colors.accent),
          Box({
            border: 1,
            borderColor: hexToRgba(RETRO_PURPLE, 0.6),
            backgroundColor: hexToRgba(RETRO_PURPLE, 0.08),
            padding: {
              Horizontal: theme.spacing.sm,
              Vertical: theme.spacing.xs,
            },
            children: [
              pixelText(PERIOD_LABELS[period].toUpperCase(), 8, RETRO_PURPLE),
            ],
          }),
        ],
      }),
      retroDivider(),
    ],
  });
}

// Compensate for the empty space above the visible flame in Fogo.svg.
function streakFlame(size: number): CanvasNode {
  return Box({
    width: size,
    height: size,
    children: [
      Box({
        positionType: Style.PositionType.Absolute,
        position: { Top: -2, Left: 0 },
        children: [
          Image({ src: FIRE_SVG_DATA_URL, width: size, height: size }),
        ],
      }),
    ],
  });
}

function streakNodes(streak?: number): CanvasNode[] {
  return streak
    ? [streakFlame(16), pixelText(String(streak), 9, STREAK_COLOR)]
    : [];
}

function nameText(name: string, muted: boolean, theme: Theme): CanvasNode {
  return Text(name, {
    fontFamily: theme.fontFamilies.body,
    fontWeight: '500',
    fontSize: theme.fontSizes.md,
    color: muted ? theme.colors.textMuted : theme.colors.textPrimary,
  });
}

function listRow(entry: Entry, theme: Theme): CanvasNode {
  const muted = isDailyEntry(entry) && !entry.solved;
  const streak = isDailyEntry(entry) ? entry.streak : undefined;

  return Row({
    width: '100%',
    justifyContent: Style.Justify.SpaceBetween,
    alignItems: Style.Align.Center,
    gap: theme.spacing.sm,
    children: [
      Box({
        width: 32,
        children: [pixelText(`#${entry.rank}`, 9, theme.colors.textPrimary)],
      }),
      avatarSquare(
        entry.displayName,
        entry.avatar,
        { size: 22, ringWidth: 1, ringColor: theme.colors.textMuted },
        theme,
      ),
      Row({
        flexGrow: 1,
        alignItems: Style.Align.Center,
        gap: 3,
        marginLeft: theme.spacing.xs,
        children: [
          nameText(
            truncateName(entry.displayName, entry.showcase?.length ? 12 : 18),
            muted,
            theme,
          ),
          ...streakNodes(streak),
        ],
      }),
      ...(entry.showcase?.length
        ? [
            Text(entry.showcase.join(' '), {
              fontFamily: theme.fontFamilies.body,
              fontSize: theme.fontSizes.md,
              color: theme.colors.textPrimary,
            }),
          ]
        : []),
      isDailyEntry(entry)
        ? dailyResult(entry, theme)
        : Row({
            gap: theme.spacing.sm,
            alignItems: Style.Align.Center,
            children: [
              pixelText(String(entry.avgScore), 10, theme.colors.accent),
              Text(`${entry.totalDays  }d`, {
                fontFamily: theme.fontFamilies.body,
                fontSize: theme.fontSizes.sm,
                color: theme.colors.textMuted,
              }),
            ],
          }),
    ],
  });
}

function streakBanner(streak: number, theme: Theme): CanvasNode {
  const daysText = streak === 1 ? 'DIA' : 'DIAS';

  return Row({
    width: '100%',
    backgroundColor: '#30211E',
    border: 2,
    borderColor: '#9B5B32',
    borderRadius: 3,
    padding: { Horizontal: theme.spacing.lg, Vertical: theme.spacing.md },
    justifyContent: Style.Justify.SpaceBetween,
    alignItems: Style.Align.Center,
    children: [
      Box({
        positionType: Style.PositionType.Absolute,
        position: { Top: 0, Left: 2 },
        width: '99%',
        height: 2,
        backgroundColor: '#DA904B',
      }),
      Box({
        positionType: Style.PositionType.Absolute,
        position: { Bottom: 0, Left: 2 },
        width: '99%',
        height: 2,
        backgroundColor: '#543025',
      }),
      Column({
        alignItems: Style.Align.FlexStart,
        gap: 4,
        children: [
          pixelText('STREAK', 12, hexToRgba(STREAK_COLOR, 1)),
          pixelText('DO SERVIDOR', 12, hexToRgba(STREAK_COLOR, 0.7)),
        ],
      }),
      Row({
        alignItems: Style.Align.Center,
        gap: theme.spacing.sm,
        children: [
          streakFlame(26),
          pixelText(`${streak}`, 26, STREAK_COLOR),
          pixelText(`${daysText}`, 12, theme.colors.textMuted),
        ],
      }),
    ],
  });
}

function dailyResult(entry: DailyEntry, theme: Theme): CanvasNode {
  const muted = theme.colors.textMuted;
  const n = entry.attempts;
  const accent = theme.colors.accent;
  const tiles: CanvasNode[] = [];
  if (!entry.solved) tiles.push(pixelText('TENTANDO...', 9, muted));
  else if (n === 1 || n === 2)
    tiles.push(
      Text(n === 1 ? 'NA MOSCA!' : 'QUASE', {
        fontFamily: RETRO_FONT,
        fontSize: 9,
        color: accent,
      }),
    );
  else {
    const compact = n >= 7;
    const misses = compact ? 5 : n - 1;
    const step = compact ? 4 : 9;
    tiles.push(
      Box({
        width: 7 + step * misses,
        height: 7,
        children: Array.from({ length: misses + 1 }, (_, i) =>
          Box({
            positionType: Style.PositionType.Absolute,
            position: { Left: i * step, Top: 0 },
            width: 7,
            height: 7,
            backgroundColor: i === misses ? accent : '#756B8A',
            border: { Bottom: 2, Left: compact ? 1 : 0 },
            borderColor: i === misses ? '#50815A' : '#443756',
          }),
        ),
      }),
      Box({ width: 2 }),
      pixelText(String(n), 11, accent),
    );
  }
  return Row({
    height: 18,
    gap: 2,
    alignItems: Style.Align.Center,
    children: tiles,
  });
}

function podiumResult(entry: Entry, metal: string, theme: Theme): CanvasNode {
  if (isDailyEntry(entry)) return dailyResult(entry, theme);
  const muted = theme.colors.textMuted;
  const content = `${entry.avgScore}<size="7"><color="${muted}"> · ${entry.totalDays}D</color></size>`;
  return Box({
    backgroundColor: theme.colors.surface,
    border: 1,
    borderColor: hexToRgba(metal, 0.45),
    padding: { Horizontal: theme.spacing.sm, Vertical: 3 },
    children: [pixelText(content, 9, theme.colors.accent)],
  });
}

const PODIUM_WIDTH = 144;
function podiumColumn(
  group: PodiumGroup,
  position: number,
  theme: Theme,
): CanvasNode {
  const entry = group.members[0];
  const streak =
    group.members.length === 1 && isDailyEntry(entry)
      ? entry.streak
      : undefined;
  const streakWidth = streak ? 22 + String(streak).length * 9 : 0;
  const { metal, height, platform, rankSize } = PODIUM_STYLES[position];
  return Column({
    width: PODIUM_WIDTH,
    margin: { Horizontal: -4 },
    alignItems: Style.Align.Center,
    gap: theme.spacing.xs,
    children: [
      groupAvatars(group.members, position, theme),
      Row({
        alignItems: Style.Align.Center,
        gap: 3,
        children: [
          Text(groupLabel(group.members), {
            fontFamily: theme.fontFamilies.body,
            fontWeight: '600',
            fontSize: theme.fontSizes.md,
            color: theme.colors.textPrimary,
            maxWidth: PODIUM_WIDTH - 8 - streakWidth,
            maxLines: 1,
            ellipsis: true,
          }),
          ...streakNodes(streak),
        ],
      }),
      podiumResult(entry, metal, theme),
      Box({
        width: PODIUM_WIDTH,
        height,
        children: [
          Image({ src: platform, width: PODIUM_WIDTH, height }),
          Box({
            positionType: Style.PositionType.Absolute,
            position: { Top: 12, Left: 0 },
            width: PODIUM_WIDTH,
            height: height - 18,
            alignItems: Style.Align.Center,
            justifyContent: Style.Justify.Center,
            children: [
              Box({
                children: [
                  Box({
                    positionType: Style.PositionType.Absolute,
                    position: { Top: 2, Left: 2 },
                    children: [
                      pixelText(String(group.rank), rankSize, '#171529'),
                    ],
                  }),
                  pixelText(String(group.rank), rankSize, metal),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function podium(groups: PodiumGroup[], theme: Theme): CanvasNode {
  return Row({
    width: '100%',
    justifyContent: Style.Justify.Center,
    padding: { Top: 24 },
    alignItems: Style.Align.FlexEnd,
    children: [1, 0, 2].flatMap((i) =>
      groups[i] ? [podiumColumn(groups[i], i, theme)] : [],
    ),
  });
}

function footer(theme: Theme): CanvasNode {
  return Row({
    width: '100%',
    justifyContent: Style.Justify.Center,
    alignItems: Style.Align.Center,
    gap: theme.spacing.sm,
    children: [
      Image({
        src: LOGO_DATA_URL,
        width: 36,
        height: 32,
      }),
      pixelText('MARQUINHOS BOT', 8, hexToRgba(RETRO_PURPLE, 0.7)),
    ],
  });
}

export function termoLeaderboardCard(
  entries: Entry[],
  period: LeaderboardPeriod,
  groupStreak: number,
  theme: Theme = leaderboardTheme,
): CanvasNode {
  const showPodium = entries.length >= 2;
  let podiumGroups: PodiumGroup[] = [];
  let listEntries: Entry[] = entries;
  if (showPodium) {
    ({ groups: podiumGroups, rest: listEntries } = splitPodium(entries));
    if (entries.some((entry) => entry.showcase?.length)) listEntries = entries;
  }

  const headerChildren: CanvasNode[] = [retroHeader(period, theme)];

  if (groupStreak > 0) {
    headerChildren.push(streakBanner(groupStreak, theme));
  }

  if (showPodium) {
    headerChildren.push(podium(podiumGroups, theme));
  }

  if (entries.length === 0) {
    headerChildren.push(
      Box({
        width: '100%',
        padding: { Vertical: theme.spacing.lg },
        justifyContent: Style.Justify.Center,
        alignItems: Style.Align.Center,
        children: [
          pixelText('SEM REGISTROS AINDA', 10, theme.colors.textMuted),
        ],
      }),
    );
  }

  const rows: CanvasNode[] = [];
  if (listEntries.length > 0) {
    const legend = isDailyEntry(listEntries[0]) ? 'TENTATIVAS' : 'MEDIA · DIAS';
    rows.push(
      Row({
        width: '100%',
        justifyContent: Style.Justify.SpaceBetween,
        children: [
          Text('CLASSIFICAÇÃO', {
            fontFamily: RETRO_FONT,
            fontSize: 7,
            color: theme.colors.textMuted,
          }),
          pixelText(legend, 7, theme.colors.textMuted),
        ],
      }),
    );
  }
  for (const entry of listEntries) {
    if (rows.length > 1) {
      rows.push(retroDivider());
    }
    rows.push(listRow(entry, theme));
  }

  const cardContent: CanvasNode[] = [
    Column({
      width: '100%',
      gap: theme.spacing.md,
      children: headerChildren,
    }),
  ];

  if (rows.length > 0) {
    cardContent.push(retroDivider());
    cardContent.push(
      Column({ width: '100%', gap: theme.spacing.sm, children: rows }),
    );
  }

  cardContent.push(retroDivider());
  if (entries.some((entry) => entry.showcase?.length)) {
    cardContent.push(
      Text('Veja detalhes em /termo-conquistas', {
        fontFamily: theme.fontFamilies.body,
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textMuted,
      }),
    );
  }
  cardContent.push(footer(theme));

  return Column({
    width: '100%',
    backgroundColor: theme.colors.bg,
    borderRadius: theme.radii.sm,
    border: 2,
    borderColor: hexToRgba(RETRO_PURPLE, 0.35),
    boxShadow: { offsetX: 5, offsetY: 5, blur: 0, color: 'rgba(0,0,0,0.55)' },
    padding: theme.spacing.lg,
    gap: theme.spacing.lg,
    children: cardContent,
  });
}
