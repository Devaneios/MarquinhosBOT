import {
  actionSchema,
  type SlotsServerMessage,
} from '@marquinhos/contracts/activity/games/slots';
import { SlotsSession } from 'modules/activity/games/slots/slots-session';
import { recordMatchResult } from 'modules/activity/shared/record-match-result';
import type { GameRoomAdapter } from '../GameRoomAdapter';
import { broadcastMessage, sendMessage } from '../sendMessage';

export const slotsAdapter: GameRoomAdapter<SlotsSession> = {
  maxPlayers: 1,
  supportsBot: false,
  supportsQueue: false,
  setup(ctx, deps) {
    const session = new SlotsSession((userId, durationMs) =>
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
        slots_sync: {
          rateLimit: { windowMs: 1000, max: 4 },
          handle(_auth, client) {
            sendMessage<SlotsServerMessage>(client, {
              type: 'slots_state',
              payload: session.state,
            });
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
            const error = session.act(auth.userId, parsed.data);
            if (error)
              return sendMessage<SlotsServerMessage>(client, {
                type: 'action_rejected',
                payload: { error },
              });
            broadcastMessage<SlotsServerMessage>(ctx, {
              type: 'slots_state',
              payload: session.state,
            });
          },
        },
      },
    };
  },
  onJoin(session, _auth, client) {
    sendMessage<SlotsServerMessage>(client, {
      type: 'slots_state',
      payload: session.state,
    });
  },
  onLeave() {
    // Other tabs can still be playing. Only room disposal ends the last game.
  },
  onDispose(session) {
    session.finish();
  },
};
