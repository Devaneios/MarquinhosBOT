import { z } from 'zod';
import { actionRejectedMessageSchema } from '../protocol';

export const symbols = [
  '🍒',
  '🍋',
  '🍊',
  '🍇',
  '🔔',
  '⭐',
  '7️⃣',
  '💎',
] as const;
export const betRange = { min: 5, max: 100, step: 5, initial: 10 } as const;
const bet = z
  .number()
  .int()
  .min(betRange.min)
  .max(betRange.max)
  .multipleOf(betRange.step);
const version = z.number().int().nonnegative();
const symbol = z.enum(symbols);
/** Each action references the last confirmed state. Stale actions only resync. */
export const actionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('spin'), version, bet }),
  z.strictObject({ kind: z.literal('stop'), version }),
  z.strictObject({ kind: z.literal('restart'), version }),
]);
export const clientMessageSchema = z.union([
  z.object({ type: z.literal('slots_action'), payload: actionSchema }),
  z.object({ type: z.literal('slots_sync') }),
  z.object({ type: z.literal('slots_records_request') }),
]);
const result = z.object({
  reels: z.tuple([symbol, symbol, symbol]),
  bet,
  multiplier: z.number().int().nonnegative(),
});
/** Confirmed spins newest first. Net is total minus wagered. waitMs is relative to publication. */
export const stateSchema = z.object({
  version,
  coins: z.number().int().nonnegative(),
  wins: version,
  best: version,
  spins: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  finished: z.boolean(),
  last: result.nullable(),
  history: z.array(result).max(5),
  wagered: z.number().int().nonnegative(),
  waitMs: z.number().int().nonnegative(),
});
/** Cumulative private totals and anonymous personal bests within the authenticated guild. */
export const recordsSchema = z.object({
  spins: version,
  wins: version,
  wagered: version,
  prizes: version,
  best: version,
  multiplier: version,
  top: z.array(z.object({ prize: version, mine: z.boolean() })).max(5),
});
export type SlotsRecords = z.infer<typeof recordsSchema>;
export const serverMessageSchema = z.union([
  z.object({ type: z.literal('slots_state'), payload: stateSchema }),
  z.object({ type: z.literal('slots_records'), payload: recordsSchema }),
  actionRejectedMessageSchema,
]);
export type SlotsState = z.infer<typeof stateSchema>;
export type SlotsAction = z.infer<typeof actionSchema>;
export type SlotsServerMessage = z.infer<typeof serverMessageSchema>;
