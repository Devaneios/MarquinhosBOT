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
]);
export const stateSchema = z.object({
  version,
  coins: z.number().int().nonnegative(),
  spins: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  finished: z.boolean(),
  last: z
    .object({
      reels: z.tuple([symbol, symbol, symbol]),
      bet,
      multiplier: z.number().int().nonnegative(),
    })
    .nullable(),
});
export const serverMessageSchema = z.union([
  z.object({ type: z.literal('slots_state'), payload: stateSchema }),
  actionRejectedMessageSchema,
]);
export type SlotsState = z.infer<typeof stateSchema>;
export type SlotsAction = z.infer<typeof actionSchema>;
export type SlotsServerMessage = z.infer<typeof serverMessageSchema>;
