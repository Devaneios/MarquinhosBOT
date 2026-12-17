import { createDb } from '@marquinhos/database/client';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import { DiscordService } from 'integrations/discord/discord.service';
import { WordleThemeController } from 'modules/wordle/community/wordle-theme.controller';
import { WordleThemeService } from 'modules/wordle/community/wordle-theme.service';
import { createTestAppConfig } from './helpers/testAppConfig';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('Terminhos guild theme permissions', () => {
  it.each([
    ['owner', [], 'owner', true],
    ['admin', ['admin-role'], 'other', true],
    ['member', ['member-role'], 'other', false],
    ['everyone-admin', [], 'other', true],
  ])(
    'checks %s against current Discord roles',
    async (kind, roles, owner, expected) => {
      globalThis.fetch = Object.assign(
        async (url: Parameters<typeof fetch>[0]) => {
          const path = new URL(url.toString()).pathname;
          return Response.json(
            path.includes('/members/')
              ? { roles }
              : {
                  owner_id: owner,
                  roles: [
                    {
                      id: 'guild',
                      permissions: kind === 'everyone-admin' ? '8' : '0',
                    },
                    { id: 'admin-role', permissions: '8' },
                    { id: 'member-role', permissions: '1024' },
                  ],
                },
          );
        },
        { preconnect: originalFetch.preconnect },
      );
      expect(
        await new DiscordService(createTestAppConfig()).isGuildAdministrator(
          'token',
          'guild',
          kind,
        ),
      ).toBe(expected);
    },
  );

  it('recognizes administrators in the Discord Get Guild response format', async () => {
    globalThis.fetch = Object.assign(
      async (url: Parameters<typeof fetch>[0]) =>
        Response.json(
          new URL(url.toString()).pathname.includes('/members/')
            ? { roles: ['admin-role'] }
            : {
                owner_id: 'owner',
                roles: [
                  { id: 'guild', permissions: 0, permissions_new: '0' },
                  { id: 'admin-role', permissions: 8, permissions_new: '8' },
                ],
              },
        ),
      { preconnect: originalFetch.preconnect },
    );
    expect(
      await new DiscordService(createTestAppConfig()).isGuildAdministrator(
        'token',
        'guild',
        'user',
      ),
    ).toBe(true);
  });

  it('fails closed when Discord cannot verify permissions', async () => {
    globalThis.fetch = Object.assign(
      async () => new Response('', { status: 503 }),
      { preconnect: originalFetch.preconnect },
    );
    await expect(
      new DiscordService(createTestAppConfig()).isGuildAdministrator(
        'token',
        'guild',
        'user',
      ),
    ).rejects.toThrow();
  });

  it('never writes when administrator verification fails', async () => {
    const set = mock(async () => 'christmas');
    const controller = new WordleThemeController(
      { set } as never,
      { isGuildAdministrator: async () => false } as never,
    );
    const request = {
      headers: { authorization: 'Bearer token' },
      user: { id: 'user' },
    };
    const input = { params: { guildId: '123' }, body: { theme: 'christmas' } };
    await expect(
      controller.update(request as never, input as never),
    ).rejects.toThrow('Administrator permission required');
    expect(set).not.toHaveBeenCalled();
  });

  it('persists only after administrator verification', async () => {
    const set = mock(async () => 'christmas' as const);
    const check = mock(async () => true);
    const controller = new WordleThemeController(
      { set } as never,
      { isGuildAdministrator: check } as never,
    );
    const request = {
      headers: { authorization: 'Bearer token' },
      user: { id: 'user' },
    };
    expect(
      await controller.update(
        request as never,
        {
          params: { guildId: '123' },
          body: { theme: 'christmas' },
        } as never,
      ),
    ).toEqual({ data: { theme: 'christmas' } });
    expect(check).toHaveBeenCalledWith('token', '123', 'user');
    expect(set).toHaveBeenCalledWith('123', 'christmas');
  });
});

describe('Terminhos guild theme persistence', () => {
  it('defaults independently per guild and persists changes in both directions', async () => {
    const handle = createDb(process.env.DATABASE_URL!, 1);
    try {
      const themes = new WordleThemeService(handle.db);
      expect(await themes.get('111')).toBe('default');
      await themes.set('111', 'christmas');
      expect(await themes.get('111')).toBe('christmas');
      expect(await themes.get('222')).toBe('default');
      await themes.set('111', 'default');
      expect(await themes.get('111')).toBe('default');
    } finally {
      await handle.close();
    }
  });
});
