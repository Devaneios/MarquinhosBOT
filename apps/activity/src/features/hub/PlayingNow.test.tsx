import '@/i18n';
import { gameIdSchema } from '@marquinhos/contracts/activity/gameId';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, mock } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';
const setActivity = mock(async (_value: unknown) => {});
mock.module('@/platform/discord/sdk', () => ({
  isMock: false,
  discordSdk: {
    commands: {
      setActivity,
      getActivityInstanceConnectedParticipants: async () => ({
        participants: [{ id: '2', nickname: 'Nati' }],
      }),
    },
  },
}));
mock.module('@/platform/api/apiBase', () => ({ apiBase: () => '/api' }));
const { PresenceProvider } =
  await import('@/platform/discord/PresenceProvider');
const { PlayingNow } = await import('./PlayingNow');
const { GamePresence } = await import('@/games/shared/presence/GamePresence');
const original = globalThis.fetch;
const identity = {
  userId: '1',
  guildId: '12',
  instanceId: 'i-1',
  accessToken: 'test',
};
afterEach(() => {
  globalThis.fetch = original;
  localStorage.clear();
});
it('shows live names, opts in explicitly, publishes the real game and withdraws it on exit', async () => {
  const sent: unknown[] = [];
  globalThis.fetch = Object.assign(
    async (_url: Parameters<typeof fetch>[0], options?: RequestInit) => {
      sent.push(JSON.parse(String(options?.body)));
      return Response.json({
        data: [{ userId: '2', game: 'blackjack', role: 'solo' }],
      });
    },
    { preconnect: original.preconnect },
  );
  const page = (game: boolean) => (
    <MemoryRouter>
      <PresenceProvider identity={identity}>
        {game ? (
          <GamePresence game="slots">
            <div />
          </GamePresence>
        ) : (
          <PlayingNow />
        )}
      </PresenceProvider>
    </MemoryRouter>
  );
  const view = render(page(false));
  const open = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Jogando agora' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  open();
  await screen.findByText('Nati');
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(screen.getByRole('link').getAttribute('href')).toBe(
    '/games/blackjack',
  );
  expect(screen.getByRole('checkbox').getAttribute('checked')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  view.rerender(page(true));
  await act(async () => {
    await Promise.resolve();
  });
  expect(
    sent.every((req) => (req as { playing: unknown }).playing === null),
  ).toBe(true);
  view.rerender(page(false));
  open();
  fireEvent.click(screen.getByRole('checkbox'));
  view.rerender(page(true));
  await waitFor(() =>
    expect(sent.at(-1)).toEqual({
      guildId: '12',
      instanceId: 'i-1',
      accessToken: 'test',
      playing: { game: 'slots', role: 'solo' },
    }),
  );
  await waitFor(() =>
    expect(setActivity).toHaveBeenCalledWith({
      activity: expect.objectContaining({
        assets: {
          large_image: expect.stringMatching(
            /(?:game-slots|\/presence\/slots\.png)$/,
          ),
          large_text: 'Caça-níqueis',
        },
      }),
    }),
  );
  view.rerender(page(false));
  await waitFor(() => expect(sent.at(-1)).toMatchObject({ playing: null }));
  expect(setActivity).toHaveBeenLastCalledWith({ activity: null });
  view.unmount();
});
it('ships a 1024px PNG for every registered game', async () => {
  for (const game of gameIdSchema.options) {
    const bytes = await Bun.file(
      new URL(`../../../public/presence/${game}.png`, import.meta.url),
    ).arrayBuffer();
    const view = new DataView(bytes);
    expect(view.getUint32(0)).toBe(0x89504e47);
    expect(view.getUint32(16)).toBe(1024);
    expect(view.getUint32(20)).toBe(1024);
  }
});
