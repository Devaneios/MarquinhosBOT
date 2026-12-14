import { chips } from '@marquinhos/contracts/activity/games/blackjack';

/** Bottom first. Keep a five on top of the reserve by breaking a larger chip. */
export function stack(amount: number, reserve = false) {
  const top = reserve && amount >= 5;
  let rest = amount - (top ? 5 : 0);
  const layers: { value: number; count: number }[] = [];
  for (const value of [...chips].reverse()) {
    const count = Math.floor(rest / value);
    if (count) layers.push({ value, count });
    rest %= value;
  }
  if (top) layers.push({ value: 5, count: 1 });
  return layers;
}

/** Accelerate at denomination boundaries while keeping exact change selectable with keys. */
export function nextBet(value: number, coins: number) {
  const step = value < 100 ? 5 : value < 1000 ? 50 : 500;
  return Math.min(
    Math.floor(coins / 5) * 5,
    (Math.floor(value / step) + 1) * step,
  );
}
