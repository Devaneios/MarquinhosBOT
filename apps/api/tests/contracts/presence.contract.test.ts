import { callContract } from '@marquinhos/api-client/bot';
import {
  syncPresence,
  voicePresence,
} from '@marquinhos/contracts/http/routes/activity';
import { afterAll, beforeAll, expect, it, spyOn } from 'bun:test';
import { AppConfig } from 'config/app.config';
import { DiscordService } from 'integrations/discord/discord.service';
import { ActivityModule } from 'modules/activity/activity.module';
import { startNestContractServer } from '../helpers/contractServer';
import { createTestAppConfig } from '../helpers/testAppConfig';
let server: Awaited<ReturnType<typeof startNestContractServer>>;
const instance = {
  application_id: '123',
  instance_id: 'i-one',
  location: { kind: 'gc', guild_id: '10', channel_id: '42' },
  users: ['1', '2', '3'],
};
const original = globalThis.fetch;
beforeAll(async () => {
  server = await startNestContractServer(
    { imports: [ActivityModule] },
    (builder) =>
      builder
        .overrideProvider(AppConfig)
        .useValue(
          createTestAppConfig({
            MARQUINHOS_API_KEY: 'contract-test-key',
            DISCORD_CLIENT_ID: '123',
            DISCORD_BOT_TOKEN: 'bot',
            REDIS_URL: undefined,
          }),
        )
        .overrideProvider(DiscordService)
        .useValue({
          getDiscordUser: async (id: string) =>
            id === 'invalid' ? null : { id },
          isGuildMember: async () => true,
        }),
  );
  globalThis.fetch = Object.assign(
    async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (
        String(url) ===
        'https://discord.com/api/v10/applications/123/activity-instances/i-one'
      ) {
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bot bot');
        return Response.json(instance);
      }
      if (String(url).startsWith('https://discord.com/'))
        return new Response(null, { status: 404 });
      return original(url, init);
    },
    { preconnect: original.preconnect },
  );
});
afterAll(async () => {
  globalThis.fetch = original;
  await server.close();
});
const body = {
  instanceId: 'i-one',
  guildId: '10',
  accessToken: '1',
  playing: { game: 'wordle', role: 'solo' } as const,
};
const voice = () =>
  callContract(server.http, voicePresence, {
    body: { guildId: '10', channelIds: ['42', '43'] },
  });
it('restricts writes and reads to verified participants and bot credentials', async () => {
  const post = async (path: string, payload: unknown) =>
    (
      await original(`${server.origin}/api/activities/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    ).status;
  expect(await post('presence', { ...body, accessToken: 'invalid' })).toBe(401);
  expect(await post('presence', { ...body, accessToken: '4' })).toBe(403);
  expect(await post('presence', { ...body, guildId: '11' })).toBe(403);
  expect(await post('presence', { ...body, instanceId: 'i-two' })).toBe(403);
  expect(
    await post('presence', {
      ...body,
      playing: { ...body.playing, guess: 'spoiler' },
    }),
  ).toBe(400);
  expect(
    await post('presence/voice', { guildId: '10', channelIds: ['42'] }),
  ).toBe(401);
});
it('uses authenticated ids, excludes self, aggregates only players and expires stale sessions', async () => {
  const sync = (
    accessToken: string,
    playing:
      typeof body.playing | { game: 'checkers'; role: 'spectator' } | null,
  ) =>
    callContract(server.http, syncPresence, {
      body: { ...body, accessToken, playing },
    });
  expect((await sync('1', body.playing)).data).toEqual([]);
  expect((await sync('2', body.playing)).data).toEqual([
    { userId: '1', ...body.playing },
  ]);
  await sync('3', { game: 'checkers', role: 'spectator' });
  expect((await voice()).data).toEqual([
    { channelId: '42', games: [{ game: 'wordle', count: 2 }] },
  ]);
  await sync('1', null);
  expect((await voice()).data[0]?.games).toEqual([
    { game: 'wordle', count: 1 },
  ]);
  const clock = spyOn(Date, 'now').mockReturnValue(Date.now() + 46000);
  try {
    expect((await voice()).data).toEqual([]);
  } finally {
    clock.mockRestore();
  }
});
