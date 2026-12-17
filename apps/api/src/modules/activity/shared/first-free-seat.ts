/**
 * Return the first entry in `seats` not present in `occupied`, defaulting to
 * the first seat when both are free or to the final seat if all appear taken.
 */
export function firstFreeSeat<TSeat>(
  occupied: Iterable<TSeat>,
  seats: readonly [TSeat, TSeat],
): TSeat {
  const taken = new Set(occupied);
  return taken.has(seats[0]) ? seats[1] : seats[0];
}
