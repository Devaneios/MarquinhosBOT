import {
  activityModeSchema,
  gameIdSchema,
} from '@marquinhos/contracts/activity/gameId';
import { isPongRulesetId } from '@marquinhos/domain/games/pong/PongRulesetRegistry';
import { Injectable } from '@nestjs/common';
import { TokenCipherService } from 'common/crypto';
import { cardGameRegistry } from 'modules/activity/games/cards/card-game-registry';
import { z } from 'zod';

const BOT_DIFFICULTIES = ['easy', 'normal', 'hard'] as const;

const wsSessionPayloadSchema = z
  .object({
    userId: z.string(),
    displayName: z.string().min(1).max(80).optional(),
    instanceId: z.string(),
    guildId: z.string(),
    guildMembershipVerified: z.literal(true).optional(),
    mode: activityModeSchema,
    game: gameIdSchema,
    difficulty: z.enum(BOT_DIFFICULTIES).optional(),
    winningScore: z.number().int().min(1).max(99).optional(),
    // Required for mode 'multi' (a room subdivides a Discord instance);
    // absent for 'single'/'local', which stay scoped per-user as before.
    roomId: z.string().min(1).optional(),
    // Only meaningful (and required) for game:'cards' — selects which
    // pluggable GameDefinition the room loads. The shape of `options` is
    // validated by that GameDefinition's own setup(), not here, so this
    // layer only needs to know "is this a known ruleset id."
    ruleset: z.string().optional(),
    options: z.record(z.string(), z.unknown()).optional(),
    // Set only on a room creator's token; read once when the room is made.
    queueEnabled: z.boolean().optional(),
  })
  .refine((payload) => payload.mode !== 'multi' || payload.roomId, {
    path: ['roomId'],
    message: 'roomId is required for mode "multi"',
  })
  .refine(
    (payload) => {
      if (payload.game === 'cards') {
        return (
          payload.ruleset !== undefined &&
          cardGameRegistry.isKnownRuleset(payload.ruleset)
        );
      }
      if (payload.game === 'pong') {
        return (
          payload.ruleset === undefined || isPongRulesetId(payload.ruleset)
        );
      }
      return payload.ruleset === undefined;
    },
    {
      path: ['ruleset'],
      message: 'ruleset does not match the selected game',
    },
  );

export type WsSessionPayload = z.infer<typeof wsSessionPayloadSchema>;

const WS_SESSION_TTL_MS = 5 * 60_000;

@Injectable()
export class WsSessionTokenService {
  constructor(private readonly cipher: TokenCipherService) {}

  mint(payload: WsSessionPayload): string {
    const parsed = wsSessionPayloadSchema.parse(payload);
    const token = this.cipher.encryptToken(
      JSON.stringify(parsed),
      Date.now() + WS_SESSION_TTL_MS,
    );
    if (!token) throw new Error('Failed to mint WS session token');
    return token;
  }

  verify(token: string): WsSessionPayload | null {
    const decrypted = this.cipher.decryptTokenFull(token);
    if (!decrypted) return null;
    if (decrypted.expiresAt !== undefined && decrypted.expiresAt < Date.now()) {
      return null;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(decrypted.token);
    } catch {
      return null;
    }
    const payload = wsSessionPayloadSchema.safeParse(parsed);
    return payload.success ? payload.data : null;
  }
}
