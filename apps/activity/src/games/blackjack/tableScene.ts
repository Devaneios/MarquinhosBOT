import {
  chips,
  ranks,
  suits,
  type BlackjackState,
} from '@marquinhos/contracts/activity/games/blackjack';
import { handValue } from '@marquinhos/domain/games/casino/blackjack';
import {
  Container,
  Rectangle,
  Sprite,
  type Application,
  type FederatedPointerEvent,
  type Texture,
} from 'pixi.js';
import type { useTranslation } from 'react-i18next';
import {
  card,
  chip,
  cream,
  draw,
  felt,
  gold,
  group,
  ink,
  label,
  palm,
} from './tableArt';

type Bet = (typeof chips)[number];
export interface TableProps {
  state: BlackjackState | undefined;
  bet: Bet;
  stake: number;
  net: number;
  status: string;
  hidden: boolean;
  fast: boolean;
  locked: boolean;
  face: string;
  line: string | undefined;
  select: (value: Bet) => void;
  deal: (value: Bet) => void;
  move: (kind: BlackjackState['allowed'][number]) => void;
}
type Translate = ReturnType<typeof useTranslation<'games', 'blackjack'>>['t'];
const colors = [0x398ad3, 0xd44255, 0x8d50d5, 0xe28c24];
type Position = { x: number; y: number };
/** Draw one confirmed playback frame. Dispose its input handlers and ticker before replacing it. */
export function renderTable(
  app: Application,
  p: TableProps,
  t: Translate,
  texture: Texture | undefined,
  previous: Map<number, Position>,
) {
  const root = group(app.stage);
  const scale = Math.min(app.screen.height / 560, app.screen.width / 360);
  const w = Math.min(910, app.screen.width / scale),
    c = w / 2;
  root.scale.set(scale);
  root.position.set(
    (app.screen.width - w * scale) / 2,
    (app.screen.height - 560 * scale) / 2,
  );
  const animate =
    !p.fast && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = p.state,
    active = state?.active ?? null,
    coins = state?.coins ?? 0;
  const descriptions = [
    p.status,
    p.line,
    t('balance') + ' ' + coins,
    active === null ? t('bet') + ' ' + p.bet : t('inPlay') + ' ' + p.stake,
  ];
  const moves: ((progress: number) => void)[] = [];
  const positions = new Map<number, Position>();
  const targets: { node: Container; name: string; run: () => void }[] = [];
  let focused = -1;
  const canvas = app.canvas as HTMLCanvasElement;
  function target(
    node: Container,
    name: string,
    width: number,
    height: number,
    run: () => void,
    enabled = true,
  ) {
    if (!enabled) {
      node.alpha = 0.48;
      return;
    }
    if (p.locked) return;
    targets.push({ node, name, run });
    node.eventMode = 'static';
    node.cursor = 'pointer';
    node.hitArea = new Rectangle(-width / 2, -height / 2, width, height);
    node
      .on('pointerover', () => node.scale.set(1.065))
      .on('pointerout', () => node.scale.set(1));
    node.on('pointertap', (event) => {
      if (event.button === 0) run();
    });
  }
  felt(root, w);
  for (const [x, title, value] of [
    [c * 0.45, t('balance'), state ? coins : '—'],
    [
      w - c * 0.45,
      active === null ? t('bet') : t('inPlay'),
      active === null ? p.bet : p.stake,
    ],
  ] as const) {
    const box = group(root, x, 94);
    draw(box)
      .roundRect(-55, -26, 110, 55, 10)
      .fill(ink)
      .stroke({ width: 2, color: 0x835342 });
    label(box, title.toUpperCase(), 0, -11, 13, gold, 100);
    label(box, String(value), 0, 10, 23, cream, 96);
  }
  const dealer = root.addChild(new Sprite(texture));
  dealer.visible = !!texture;
  dealer.anchor.set(0.5, 1);
  dealer.position.set(c, 150);
  dealer.width = dealer.height = 96;
  if (p.line) {
    const bubble = group(root, c, 26);
    const text = label(bubble, p.line, 0, 0, 15, ink, w - 42, true);
    const r = Math.max(42, text.width / 2 + 14);
    const g = draw(bubble);
    bubble.setChildIndex(g, 0);
    g.roundRect(-r, -24, r * 2, 49, 8)
      .fill(cream)
      .stroke({ width: 3, color: ink })
      .poly([-8, 22, 0, 32, 9, 22])
      .fill(cream);
  }
  const shoeX = w - Math.min(104, w * 0.18);
  if (
    active === null &&
    w >= 390 &&
    (state?.dealer.length ?? 0) * 59 < 2 * (shoeX - 38 - c)
  ) {
    for (const x of [w - shoeX, shoeX]) {
      const seal = group(root, x, 217);
      seal.alpha = 0.55;
      draw(seal)
        .circle(0, 0, 34)
        .stroke({ color: gold, width: 1 })
        .circle(0, 0, 30)
        .stroke({ color: gold, width: 1 });
      label(seal, x < c ? '♠' : '♥', 0, -8, 26, gold);
      label(seal, '3 : 2', 0, 12, 13, gold);
    }
  }
  const split = state?.allowed.includes('split');
  function hand(
    cards: number[],
    x: number,
    y: number,
    title: string,
    width: number,
    hidden = false,
    pair = false,
    playing = false,
  ) {
    const { total, soft } = handValue(cards);
    const score = cards.length
      ? '  ' +
        (soft && total < 21 && cards.length > 1 ? total - 10 + ' / ' : '') +
        total
      : '';
    descriptions.push(
      title +
        score +
        ' ' +
        cards
          .map((id) => ranks[id % 13]! + suits[Math.floor(id / 13)])
          .join(' ') +
        (hidden ? ' ' + t('hidden') : ''),
    );
    label(
      root,
      (playing ? '▶ ' : '') + title + score,
      x,
      y - 53,
      16,
      playing ? gold : cream,
      width,
    );
    const ids = hidden ? [...cards, -1] : cards;
    if (!ids.length) {
      for (const dx of [-30, 30])
        draw(root)
          .roundRect(x + dx - 26, y - 37, 52, 74, 4)
          .stroke({ width: 2, color: 0x42937a });
    }
    const step = Math.min(
      pair ? 142 : 59,
      (width - 56) / Math.max(1, ids.length - 1),
    );
    ids.forEach((id, index) => {
      const tx = x + (index - (ids.length - 1) / 2) * step;
      const node = group(root, tx, y);
      const flip = y === 219 && index === 1 && id !== -1 && previous.has(-1);
      const from = previous.get(flip ? -1 : id) ?? { x: shoeX, y: 219 };
      positions.set(id, { x: tx, y });
      card(node, id);
      if (animate) {
        const back = flip ? group(root, tx, y) : null;
        if (back) card(back, -1);
        moves.push((progress) => {
          const k = (1 - progress) ** 3;
          node.position.set(tx + (from.x - tx) * k, y + (from.y - y) * k);
          if (back) {
            back.scale.x = Math.max(0, 1 - progress * 2);
            node.scale.x = Math.max(0, progress * 2 - 1);
          }
        });
      }
    });
  }
  hand(
    state?.dealer ?? [],
    c,
    219,
    t('dealer'),
    active === null ? w - 84 : w - 206,
    p.hidden,
  );
  const rule = draw(root);
  rule
    .moveTo(38, 280)
    .lineTo(w - 38, 280)
    .stroke({ color: 0xc0ac67, width: 1 });
  const banner = label(
    root,
    p.status,
    c,
    280,
    17,
    p.net > 0 ? 0x94ffb2 : gold,
    w - 94,
  );
  rule
    .roundRect(c - banner.width / 2 - 14, 266, banner.width + 28, 28, 14)
    .fill(0x093633);
  const hands = state?.hands ?? [];
  if (!hands.length) hand([], c, 360, t('you'), w - 72);
  hands.forEach((h, i) => {
    const single = hands.length === 1;
    const x = single ? c : c + ((i === 0 ? -1 : 1) * (c - 32)) / 2;
    hand(
      h.cards,
      x,
      360,
      single ? t('you') : t('hand', { n: i + 1 }),
      single ? w - 74 : c - 39,
      false,
      split,
      active === i,
    );
    const amount = label(
      root,
      h.bet + (h.result ? ' ' + t(h.result) : ''),
      x + 10,
      417,
      14,
      cream,
      c - 68,
    );
    const coin = group(root, x - amount.width / 2 - 3, 417);
    draw(coin).circle(0, 0, 7).fill(0xe09432).stroke({ color: gold, width: 2 });
    if (animate && !previous.size)
      moves.push((progress) => {
        coin.y = 417 + 84 * (1 - progress) ** 3;
        coin.scale.set(1 + 2 * (1 - progress) ** 3);
      });
  });
  if (active !== null) {
    const bank = group(root, w - shoeX, 216);
    for (let i = 0; i < 3; i++) chip(group(bank, 0, 5 - i * 6), '2×', 0xda8b21);
    label(bank, t('double'), 0, 40, 15, gold);
    target(
      bank,
      t('double'),
      76,
      96,
      () => p.move('double'),
      state?.allowed.includes('double'),
    );
    const shoe = group(root, shoeX, 216);
    for (let i = 0; i < 3; i++) {
      const deck = group(shoe, i * 4 - 4, -i * 3);
      card(deck, -1);
      deck.scale.set(0.78);
      deck.angle = i * 7 - 8;
    }
    label(shoe, t('hit'), 0, 40, 15, gold);
    target(
      shoe,
      t('hit'),
      76,
      96,
      () => p.move('hit'),
      state?.allowed.includes('hit'),
    );
    if (split) {
      const pair = group(root, c, 360);
      label(pair, '◀  ▶', 0, -10, 21, gold);
      label(pair, t('split'), 0, 13, 15);
      target(pair, t('split'), 204, 78, () => p.move('split'));
    }
    const stop = group(root, c, 468);
    draw(stop)
      .ellipse(0, 0, 48, 30)
      .fill(0x0b443d)
      .stroke({ color: gold, width: 2 });
    palm(stop);
    label(stop, t('stand'), 0, 40, 16, gold);
    target(
      stop,
      t('stand'),
      108,
      92,
      () => p.move('stand'),
      state?.allowed.includes('stand'),
    );
  } else {
    const spot = group(root, c, 452);
    const ring = draw(spot);
    ring
      .ellipse(0, 0, 85, 23)
      .fill(0x093833)
      .stroke({ color: gold, width: 2 })
      .ellipse(0, 0, 80, 19)
      .stroke({ color: 0xce9250, width: 1 });
    const caption = state?.history.length
      ? t('again', { bet: p.bet })
      : t('deal', { bet: p.bet });
    const message =
      state && coins < p.bet ? t(coins < 10 ? 'empty' : 'lower') : caption;
    label(spot, message, 0, 0, 16, gold, 149);
    let dragging = false;
    const gap = Math.min(87, (w - 96) / 3.7);
    chips.forEach((value, i) => {
      const token = group(root, c + (i - 1.5) * gap, 501);
      if (value === p.bet) draw(token).circle(0, 1, 31).fill(gold);
      chip(token, value, colors[i]!);
      target(
        token,
        String(value),
        60,
        57,
        () => {
          if (!dragging) p.select(value);
        },
        value <= coins,
      );
      if (p.locked || coins < value) return;
      let start: Position | undefined,
        pointer = -1;
      const ghost = group(root);
      ghost.visible = false;
      chip(ghost, value, colors[i]!);
      const over = (pos: Position) =>
        ((pos.x - c) / 86) ** 2 + ((pos.y - 452) / 25) ** 2 <= 1;
      token.on('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        dragging = false;
        pointer = e.pointerId;
        start = e.getLocalPosition(root);
        if (e.pointerType !== 'touch') canvas.setPointerCapture(pointer);
      });
      token.on('globalpointermove', (e) => {
        if (!start || pointer !== e.pointerId) return;
        const pos = e.getLocalPosition(root);
        if (Math.hypot(pos.x - start.x, pos.y - start.y) > 7) dragging = true;
        ghost.visible = dragging;
        ghost.position.copyFrom(pos);
        spot.scale.set(over(pos) ? 1.08 : 1);
      });
      function release(e: FederatedPointerEvent) {
        if (!start || pointer !== e.pointerId) return;
        start = undefined;
        ghost.visible = false;
        spot.scale.set(1);
        if (
          dragging &&
          e.type !== 'pointercancel' &&
          over(e.getLocalPosition(root))
        ) {
          p.select(value);
          p.deal(value);
        }
      }
      token
        .on('pointerup', release)
        .on('pointerupoutside', release)
        .on('pointercancel', release);
    });
    target(spot, caption, 170, 46, () => p.deal(p.bet), coins >= p.bet);
    if (coins < p.bet) descriptions.push(message);
  }
  const focus = draw(root);
  function announce() {
    canvas.setAttribute(
      'aria-label',
      [...descriptions, ...targets.map((a) => a.name), targets[focused]?.name]
        .filter(Boolean)
        .join('. '),
    );
  }
  announce();
  function key(e: KeyboardEvent) {
    if (!targets.length) return;
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      focused =
        focused < 0 && dir < 0
          ? targets.length - 1
          : (focused + dir + targets.length) % targets.length;
      const node = targets[focused]!.node;
      const area = node.hitArea as Rectangle;
      focus
        .clear()
        .roundRect(node.x + area.x, node.y + area.y, area.width, area.height, 6)
        .stroke({ color: cream, width: 3 });
      announce();
    } else if (
      (e.key === 'Enter' || e.key === ' ') &&
      !e.repeat &&
      focused >= 0
    ) {
      e.preventDefault();
      targets[focused]?.run();
    }
  }
  canvas.addEventListener('keydown', key);
  let elapsed = 0;
  function tick() {
    elapsed += app.ticker.deltaMS;
    moves.forEach((move) => move(Math.min(1, elapsed / 315)));
    if (elapsed >= 315) app.ticker.remove(tick);
  }
  if (moves.length) {
    moves.forEach((move) => move(0));
    app.ticker.add(tick);
  }
  return {
    positions,
    setFace(next: Texture) {
      dealer.texture = next;
      dealer.width = dealer.height = 96;
      dealer.visible = true;
    },
    destroy() {
      canvas.removeEventListener('keydown', key);
      app.ticker.remove(tick);
      root.destroy({ children: true });
    },
  };
}
