/** Assigns consecutive ranks, giving equal keys the same rank. */
export function denseRanks(keys: string[]): number[] {
  const ranks: number[] = [];
  keys.forEach((key, i) => {
    if (i === 0) {
      ranks.push(1);
    } else {
      ranks.push(key === keys[i - 1] ? ranks[i - 1] : ranks[i - 1] + 1);
    }
  });
  return ranks;
}
