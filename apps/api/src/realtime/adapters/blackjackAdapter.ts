import {
  actionSchema,
  type BlackjackAction,
  type BlackjackMessage,
} from '@marquinhos/contracts/activity/games/blackjack';
import type { Client } from 'colyseus';
import type { GameRoomAdapter } from '../GameRoomAdapter';
import { broadcastMessage, sendMessage } from '../sendMessage';

type Session = {
  sync: (
    user: string,
    client: Client,
    action?: BlackjackAction,
  ) => Promise<void>;
};
export const blackjackAdapter: GameRoomAdapter<Session> = {
  maxPlayers: 1,
  supportsBot: false,
  supportsQueue: false,
  reconnectOnDrop: 'always',
  setup(ctx, deps) {
    const session: Session = {
      async sync(user, client, action) {
        const { state, rejected } = await deps.blackjack.play(
          user,
          ctx.guildId,
          action,
        );
        const message: BlackjackMessage = {
          type: 'blackjack_state',
          payload: state,
        };
        if (action && !rejected) broadcastMessage(ctx, message);
        else sendMessage(client, message);
        if (rejected)
          sendMessage<BlackjackMessage>(client, {
            type: 'action_rejected',
            payload: { error: 'A mesa mudou ou a jogada não está disponível.' },
          });
      },
    };
    return {
      session,
      messageHandlers: {
        blackjack_sync: {
          rateLimit: { windowMs: 1000, max: 4 },
          handle: (auth, client) => session.sync(auth.userId, client),
        },
        blackjack_action: {
          rateLimit: { windowMs: 1000, max: 8 },
          handle(auth, client, raw) {
            const action = actionSchema.safeParse(raw);
            if (!action.success)
              return sendMessage<BlackjackMessage>(client, {
                type: 'action_rejected',
                payload: { error: 'Jogada inválida.' },
              });
            return session.sync(auth.userId, client, action.data);
          },
        },
      },
    };
  },
  onJoin(session, auth, client) {
    return session.sync(auth.userId, client);
  },
  onLeave() {
    /* A hand belongs to the player, not the connection. */
  },
  onDispose() {
    /* Resume from storage on the next join. */
  },
};
