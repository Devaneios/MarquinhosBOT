import {
  actionSchema,
  type SlotsServerMessage,
} from '@marquinhos/contracts/activity/games/slots';
import { SlotsSession } from 'modules/activity/games/slots/slots-session';
import { recordMatchResult } from 'modules/activity/shared/record-match-result';
import type { GameRoomAdapter } from '../GameRoomAdapter';
import { broadcastMessage, sendMessage } from '../sendMessage';

function sync(
  session: SlotsSession,
  userId: string,
  client: import('colyseus').Client,
) {
  return session.enqueue(async () => {
    await session.refresh(userId);
    sendMessage<SlotsServerMessage>(client, {
      type: 'slots_state',
      payload: session.snapshot(userId),
    });
  });
}

export const slotsAdapter: GameRoomAdapter<SlotsSession> = {
  maxPlayers: 1,
  supportsBot: false,
  supportsQueue: false,
  reconnectOnDrop: 'always',
  setup(ctx, deps) {
    const session = new SlotsSession(
      async (userId) =>
        (await deps.gamification.getUserLevel(userId, ctx.guildId)).coins,
      (userId, stake, prize) =>
        deps.gamification.settleSlots(userId, ctx.guildId, stake, prize),
      (userId, durationMs) =>
        recordMatchResult(deps.gamification, {
          gameType: 'slots',
          guildId: ctx.guildId,
          durationMs,
          results: [{ userId, position: 1 }],
        }),
    );
    return {
      session,
      messageHandlers: {
        slots_records_request: {
          rateLimit: { windowMs: 1000, max: 4 },
          async handle(auth, client) {
            const payload = await deps.gamification.slotsRecords(
              auth.userId,
              ctx.guildId,
            );
            sendMessage<SlotsServerMessage>(client, {
              type: 'slots_records',
              payload,
            });
          },
        },
        slots_sync: {
          rateLimit: { windowMs: 1000, max: 4 },
          handle(auth, client) {
            return sync(session, auth.userId, client);
          },
        },
        slots_action: {
          rateLimit: { windowMs: 1000, max: 8 },
          handle(auth, client, raw) {
            const parsed = actionSchema.safeParse(raw);
            if (!parsed.success)
              return sendMessage<SlotsServerMessage>(client, {
                type: 'action_rejected',
                payload: { error: 'Ação inválida.' },
              });
            return session.enqueue(async () => {
              const error = await session.act(auth.userId, parsed.data);
              if (error) {
                sendMessage<SlotsServerMessage>(client, {
                  type: 'slots_state',
                  payload: session.snapshot(auth.userId),
                });
                return sendMessage<SlotsServerMessage>(client, {
                  type: 'action_rejected',
                  payload: { error },
                });
              }
              broadcastMessage<SlotsServerMessage>(ctx, {
                type: 'slots_state',
                payload: session.snapshot(auth.userId),
              });
            });
          },
        },
      },
    };
  },
  onJoin(session, auth, client) {
    return sync(session, auth.userId, client);
  },
  onLeave() {
    // Other tabs can still be playing. Only room disposal ends the last game.
  },
  onDispose(session) {
    void session.enqueue(() => session.finish());
  },
};
