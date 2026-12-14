import { z } from 'zod';
import { actionRejectedMessageSchema } from '../protocol';

/** Suit-major index in a single deck. Only exposed cards are sent to clients. */
export const ranks = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;
export const suits = ['♠', '♥', '♦', '♣'] as const;
/** Wallet denominations include change below the minimum wager. */
export const chips = [1, 5, 10, 20, 50, 100, 500, 1000] as const;
/** The server also checks coverage against the locked guild wallet. */
export const chipSchema = z.number().int().positive().multipleOf(5);
const count = z.number().int().nonnegative();
export const cardSchema = count.max(51);
export const playSchema = z.enum(['hit', 'stand', 'double', 'split']);
export const actionSchema = z.union([
  z.strictObject({ kind: z.literal('deal'), bet: chipSchema, version: count }),
  z.strictObject({ kind: playSchema, version: count }),
]);
export const clientMessageSchema = z.union([
  z.object({ type: z.literal('blackjack_sync') }),
  z.object({ type: z.literal('blackjack_action'), payload: actionSchema }),
]);
export const resultSchema = z.enum(['win', 'loss', 'push', 'natural']);
export const handSchema = z.object({
  cards: z.array(cardSchema),
  bet: count,
  result: resultSchema.nullable(),
});
export const summarySchema = z.object({
  stake: count,
  paid: count,
  results: z.array(resultSchema),
});
export const statsSchema = z.object({
  rounds: count,
  wins: count,
  naturals: count,
  splitWins: count,
  best: count,
  staked: count,
  paid: count,
});
export const stateSchema = z.object({
  baseBet: chipSchema,
  version: count,
  coins: count,
  dealer: z.array(cardSchema),
  hands: z.array(handSchema).max(2),
  active: count.nullable(),
  allowed: z.array(playSchema),
  stats: statsSchema,
  history: z.array(summarySchema).max(5),
});
export const serverMessageSchema = z.union([
  z.object({ type: z.literal('blackjack_state'), payload: stateSchema }),
  actionRejectedMessageSchema,
]);
export type BlackjackState = z.infer<typeof stateSchema>;
export type BlackjackAction = z.infer<typeof actionSchema>;
export type BlackjackMessage = z.infer<typeof serverMessageSchema>;
