import {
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
  type Texture,
} from 'pixi.js';
import type { useTranslation } from 'react-i18next';
import {
  cream,
  draw,
  felt,
  gold,
  group,
  ink,
  label,
  palm,
  pile,
} from './tableArt';
import { tablePieces } from './tablePieces';
import { ringPath } from './tableProjection';

import { gestures } from './tableGestures';
import { nextBet, stack } from './wager';
type Bet = number;
export interface TableProps {
  state: BlackjackState | undefined;
  selected?: boolean;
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
  const input = gestures(canvas, root);
  let cleanup = () => {};
  function target(
    node: Container,
    name: string,
    width: number,
    height: number,
    run: () => void,
    enabled: boolean | undefined,
    kind: 'hit' | 'stand' | 'double' | 'split',
    movable = node,
  ) {
    if (!enabled) {
      node.alpha = 0.42;
      return;
    }
    if (p.locked) return;
    targets.push({ node, name, run });

    const home = { x: movable.x, y: movable.y };
    let side = 1;
    input.bind(node, width, height, {
      start(at) {
        side = at.x < c ? -1 : 1;
      },
      move(at, from) {
        if (kind === 'split') {
          const card = pairNodes[side === -1 ? 0 : 1];
          if (card)
            card.x =
              c +
              side * (71 + Math.min(30, Math.max(0, (at.x - from.x) * side)));
        } else if (kind === 'stand')
          node.x = c + Math.max(-80, Math.min(80, at.x - from.x));
        else {
          movable.x = home.x + at.x - from.x;
          movable.y = home.y + at.y - from.y;
        }
      },
      end(at, from, dragged, cancel) {
        movable.position.copyFrom(home);
        pairNodes.forEach((n, i) => (n.x = c + (i ? 71 : -71)));
        const dx = at.x - from.x;
        const valid =
          kind === 'split'
            ? dx * side > 25
            : kind === 'stand'
              ? Math.abs(dx) > 38
              : at.y > 300 && at.y < 440 && Math.abs(at.x - c) < c - 20;
        if (!cancel && (!dragged || valid)) run();
      },
    });
  }
  const pairNodes: Container[] = [];
  felt(root, w);
  const pieces = tablePieces(app, root, c);
  if (active !== null) {
    label(root, t('balance') + ' · ' + coins, c * 0.43, 96, 16, gold, c - 78);
    label(
      root,
      t('inPlay') + ' · ' + p.stake,
      w - c * 0.43,
      96,
      16,
      gold,
      c - 78,
    );
  }
  const dealer = root.addChild(new Sprite(texture));
  dealer.visible = !!texture;
  dealer.anchor.set(0.5, 1);
  dealer.position.set(c, 170);
  dealer.width = dealer.height = 128;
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
    if (!cards.length && !hidden) return;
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
      y === 219 ? 185 : y - 50,
      16,
      playing ? gold : cream,
      width,
    );
    const ids = hidden ? [...cards, -1] : cards;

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
      if (pair) pairNodes.push(node);
      pieces.card(node, id, y === 360 ? Math.atan((tx - c) / 620) : 0);
      if (animate) {
        const back = flip ? group(root, tx, y) : null;
        if (back) pieces.card(back, -1);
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
  const hands = state?.hands ?? [];
  if (!hands.length) {
    const title = group(root, c, 224);
    title.alpha = 0.72;
    pieces.title(title, w);
    label(root, '♦   3 : 2   ♦', c, 191, 16, gold);
  }
  const banner = label(
    root,
    p.status,
    c,
    268,
    17,
    p.net > 0 ? 0x94ffb2 : gold,
    w - 94,
  );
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
      412,
      14,
      cream,
      c - 68,
    );
    const coin = group(root, x - amount.width / 2 - 3, 412);
    draw(coin)
      .ellipse(0, 0, 8, 5)
      .fill(0xe09432)
      .stroke({ color: gold, width: 2 });
    if (animate && !previous.size)
      moves.push((progress) => {
        coin.y = 412 + 84 * (1 - progress) ** 3;
        coin.scale.set(1 + 2 * (1 - progress) ** 3);
      });
  });
  if (active !== null) {
    const bank = group(root, w - shoeX, 216);
    for (let i = 0; i < 3; i++) {
      const layer = group(bank, 0, 5 - i * 5);
      pieces.chip(layer, '2×', 0xda8b21, 1.24);
    }
    label(bank, t('double'), 0, 34, 15, gold);
    target(
      bank,
      t('double'),
      76,
      96,
      () => p.move('double'),
      state?.allowed.includes('double'),
      'double',
    );
    const shoe = group(root, shoeX, 216);
    let topCard = shoe;
    for (let i = 0; i < 3; i++) {
      const deck = group(shoe, 0, 5 - i * 4);
      topCard = deck;
      pieces.card(deck, -1);
    }
    label(shoe, t('hit'), 0, 34, 15, gold);
    target(
      shoe,
      t('hit'),
      76,
      96,
      () => p.move('hit'),
      state?.allowed.includes('hit'),
      'hit',
      topCard,
    );
    if (split) {
      const pair = group(root, c, 360);
      label(pair, '◀  ▶', 0, -10, 21, gold);
      label(pair, t('split'), 0, 13, 15);
      target(pair, t('split'), 204, 78, () => p.move('split'), true, 'split');
    }
    const stop = group(root, c, 459);
    palm(stop);
    label(stop, t('stand'), 0, 32, 16, gold);
    target(
      stop,
      t('stand'),
      108,
      92,
      () => p.move('stand'),
      state?.allowed.includes('stand'),
      'stand',
    );
  } else {
    const x = c - Math.min(108, c * 0.49);
    const wallet = group(root, x, 453);
    const selected = group(root, c, 463);
    draw(wallet)
      .poly(ringPath(x - c, 453, 26))
      .fill(0x093934)
      .stroke({ width: 1, color: gold, alpha: 0.6 });
    const reserve = group(wallet);
    const bundle = group(selected);

    const spot = group(root, c, hands.length ? 268 : 364);
    spot.visible = !hands.length;
    if (hands.length && coins < 5 && !p.locked)
      label(root, t('empty'), c + 38, 473, 14, gold, c - 20);
    const ring = draw(spot);
    ring
      .poly(ringPath(0, 364, 84))
      .stroke({ width: 2, color: gold, alpha: 0.72 });
    if (!hands.length)
      ring
        .poly(ringPath(0, 364, 77))
        .stroke({ width: 1, color: gold, alpha: 0.6 });
    const hint = label(
      spot,
      coins < 5 ? t('empty') : t('drag'),
      0,
      0,
      14,
      gold,
      144,
    );
    const balance = label(
      root,
      t('balance') + ' ' + coins,
      x,
      483,
      14,
      cream,
      94,
    );
    const caption = label(
      root,
      t('bet') + ' ' + p.bet,
      c + 12,
      491,
      14,
      gold,
      112,
    );
    const flying = group(root);
    flying.visible = false;
    let travel = false;
    let value = 0,
      drag = false,
      holding = false,
      deadline = 0,
      lift = 0;
    function show(v: number) {
      const first = !value;
      if (animate && v > value && !first) {
        pile(flying, stack(v - value), pieces.chip);
        flying.visible = true;
      } else flying.visible = false;
      value = v;
      balance.text = t('balance') + ' ' + (coins - v);
      pile(reserve, stack(coins - v, true), pieces.chip);
      pile(bundle, stack(v), pieces.chip);
      caption.text = t('bet') + ' ' + v;
      selected.visible = v > 0;
      lift = animate ? 1 : 0;
      travel = first;
    }
    const original = p.selected ? p.bet : 0;
    const idleCaption = coins < 5 ? '' : t('bet') + ' ' + p.bet;

    show(original);
    lift = 0;
    caption.text = idleCaption;
    function tickStack() {
      if (holding && !drag && performance.now() >= deadline) {
        const next = nextBet(value, coins);
        if (next > value) show(next);
        deadline = performance.now() + 180;
      }
      lift = Math.max(0, lift - app.ticker.deltaMS / 160);
      if (flying.visible) {
        flying.position.set(
          c - (c - x) * lift,
          463 - 35 * Math.sin(lift * Math.PI),
        );
        if (drag || !lift) flying.visible = false;
      }
      if (!drag) {
        selected.x = c - (travel ? c - x : 0) * lift;
        selected.y = 463 - (travel ? 29 : 9) * Math.sin(lift * Math.PI);
      }
    }
    if (!p.locked && coins >= 5) {
      cleanup = () => {
        app.ticker.remove(tickStack);
      };
      const over = (at: Position) =>
        at.y >= 155 && at.y <= 425 && Math.abs(at.x - c) < c - 36;
      function bind(node: Container) {
        input.bind(node, 76, 86, {
          start() {
            app.ticker.add(tickStack);
            holding = true;
            deadline = performance.now() + 420;
            if (node === wallet) {
              show(5);
              tickStack();
            }
          },
          move(at) {
            drag = true;
            selected.position.set(at.x, at.y - 24);
            if (hands.length) banner.text = over(at) ? t('drop') : t('drag');
            hint.text = over(at) ? t('drop') : t('drag');
            spot.scale.set(over(at) ? 1.08 : 1);
          },
          end(at, _from, dragged, cancel) {
            app.ticker.remove(tickStack);
            holding = false;
            drag = false;

            lift = 0;
            tickStack();
            banner.text = p.status;
            spot.scale.set(1);
            hint.text = t('drag');
            if (cancel || (dragged && !over(at))) {
              show(original);
              flying.visible = false;
              caption.text = idleCaption;
              return;
            }
            p.select(value);
            if (dragged) p.deal(value);
          },
        });
      }
      bind(wallet);
      bind(selected);
      targets.push({
        node: wallet,
        name: t('bet') + ' ' + p.bet,
        run: () => p.select(nextBet(p.bet, coins)),
      });
      spot.hitArea = new Rectangle(-80, -20, 160, 40);
      if (coins >= p.bet)
        targets.push({
          node: spot,
          name: t('deal', { bet: p.bet }),
          run: () => p.deal(value || p.bet),
        });
    }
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
    if (input.busy) return;
    if (active === null && coins >= 5 && ['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      p.select(
        Math.min(
          Math.floor(coins / 5) * 5,
          Math.max(5, p.bet + (e.key === '-' ? -5 : 5)),
        ),
      );
      return;
    }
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
    get busy() {
      return input.busy;
    },
    setFace(next: Texture) {
      dealer.texture = next;
      dealer.width = dealer.height = 128;
      dealer.visible = true;
    },
    destroy() {
      cleanup();
      input.destroy();
      canvas.removeEventListener('keydown', key);
      app.ticker.remove(tick);
      root.destroy({ children: true });
      pieces.destroy();
    },
  };
}
