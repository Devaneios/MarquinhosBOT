import { describe, expect, it } from 'bun:test';
import type { DiscordUser } from 'integrations/discord/discord.service';
import {
  ActivitySessionService,
  InvalidActivitySessionError,
} from 'modules/activity/activity-session.service';
import { roomKey } from 'modules/activity/room-key';
import { testWsSessionTokens } from './helpers/wsSessionTokens';

const service = () => new ActivitySessionService(testWsSessionTokens);
const user: DiscordUser = { id: 'user-1', global_name: 'Global' };

describe('ActivitySessionService', () => {
  it('marks a single-player Wordle session as membership-verified', () => {
    const session = service().issueSession(user, {
      instanceId: 'inst-1',
      guildId: 'guild-1',
      mode: 'single',
      game: 'wordle',
    });

    expect(testWsSessionTokens.verify(session.token)).toMatchObject({
      guildMembershipVerified: true,
    });
  });

  it('binds a multi session to its room', () => {
    const request = {
      instanceId: 'inst-1',
      guildId: 'guild-1',
      mode: 'multi',
      game: 'tic-tac-toe',
      roomId: 'ROOM01',
    } as const;
    const session = service().issueSession(user, request);

    expect(session.roomKey).toBe(roomKey({ ...request, userId: user.id }));
  });

  it('rejects an unknown Pong ruleset', () => {
    expect(() =>
      service().issueSession(user, {
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode: 'single',
        game: 'pong',
        ruleset: 'unknown-ruleset',
      }),
    ).toThrow(new InvalidActivitySessionError('Invalid Pong ruleset'));
  });

  it('uses the Pong default for an invalid best-of without discarding ranked', () => {
    const session = service().issueSession(user, {
      instanceId: 'inst-1',
      guildId: 'guild-1',
      mode: 'single',
      game: 'pong',
      options: { bestOf: 2, ranked: false },
    });

    expect(testWsSessionTokens.verify(session.token)?.options).toEqual({
      bestOf: 2,
      ranked: false,
    });
  });

  it('creates a room with a six-character id from the room alphabet', () => {
    const room = service().createRoom(user, {
      instanceId: 'inst-1',
      guildId: 'guild-1',
      game: 'tic-tac-toe',
      queueEnabled: true,
    });

    expect(room.roomId).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    expect(testWsSessionTokens.verify(room.token)?.queueEnabled).toBe(true);
  });

  it('requires a known ruleset for cards in both issueSession and createRoom', () => {
    expect(() =>
      service().issueSession(user, {
        instanceId: 'inst-1',
        guildId: 'guild-1',
        mode: 'multi',
        game: 'cards',
        roomId: 'ROOM01',
      }),
    ).toThrow(new InvalidActivitySessionError('Invalid card ruleset'));

    expect(() =>
      service().createRoom(user, {
        instanceId: 'inst-1',
        guildId: 'guild-1',
        game: 'cards',
        queueEnabled: false,
        ruleset: 'not-a-ruleset',
      }),
    ).toThrow(new InvalidActivitySessionError('Invalid card ruleset'));

    const room = service().createRoom(user, {
      instanceId: 'inst-1',
      guildId: 'guild-1',
      game: 'cards',
      queueEnabled: false,
      ruleset: 'truco-1v1',
    });

    expect(testWsSessionTokens.verify(room.token)?.ruleset).toBe('truco-1v1');
    expect(room.roomKey).toContain(':cards:multi:truco-1v1');
  });

  it('validates optional ruleset in createRoom for pong and rejects rulesets on other games', () => {
    expect(() =>
      service().createRoom(user, {
        instanceId: 'inst-1',
        guildId: 'guild-1',
        game: 'pong',
        queueEnabled: false,
        ruleset: 'unknown-pong',
      }),
    ).toThrow(new InvalidActivitySessionError('Invalid Pong ruleset'));

    expect(() =>
      service().createRoom(user, {
        instanceId: 'inst-1',
        guildId: 'guild-1',
        game: 'tic-tac-toe',
        queueEnabled: false,
        ruleset: 'truco',
      }),
    ).toThrow(
      new InvalidActivitySessionError('Ruleset is not supported for this game'),
    );
  });
});
