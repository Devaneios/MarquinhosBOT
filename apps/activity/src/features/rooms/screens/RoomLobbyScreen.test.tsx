import '@/i18n';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import type { RoomListing } from '../api/roomApi';

const identity: DiscordIdentity = {
  userId: 'u1',
  guildId: 'g1',
  instanceId: 'i1',
  accessToken: 'acc',
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockDeps(
  rooms: RoomListing[],
  overrides: {
    createdRoom?: { roomId: string; token: string; roomKey: string };
    participants?: Record<string, string>;
  } = {},
) {
  const responses: [string, unknown][] = [
    ['/activities/rooms/list', rooms],
    [
      '/activities/rooms',
      overrides.createdRoom ?? {
        roomId: 'NEWROOM',
        token: 'tok',
        roomKey: 'key',
      },
    ],
    ['/activities/ws-session', { token: 'tok', roomKey: 'key' }],
  ];
  globalThis.fetch = Object.assign(
    async (input: Parameters<typeof fetch>[0]) => {
      const url = input.toString();
      const match = responses.find(([path]) => url.endsWith(path));
      if (!match) return new Response('', { status: 404 });
      return new Response(JSON.stringify({ data: match[1] }), { status: 200 });
    },
    { preconnect: originalFetch.preconnect },
  );
  mock.module('@/platform/discord/participants', () => ({
    getParticipantDisplayNames: async () => overrides.participants ?? {},
  }));
}

describe('RoomLobbyScreen', () => {
  it('lists open multiplayer rooms and lets the user join one', async () => {
    mockDeps([
      {
        instanceId: 'i1',
        roomId: 'ROOM01',
        game: 'tic-tac-toe',
        hostUserId: 'u2',
        playerCount: 1,
        spectatorCount: 0,
        queueDepth: 0,
        queueEnabled: false,
        mode: 'multi',
      },
    ]);
    const { RoomLobbyScreen } = await import(
      `./RoomLobbyScreen.tsx?${Math.random()}`
    );
    const onRoomReady = mock(() => {});

    render(
      <RoomLobbyScreen
        identity={identity}
        onRoomReady={onRoomReady}
        onBack={() => {}}
      />,
    );

    await waitFor(() => expect(screen.getByText(/ROOM01/i)).toBeTruthy());

    fireEvent.click(screen.getByText(/ROOM01/i));

    await waitFor(() =>
      expect(onRoomReady).toHaveBeenCalledWith({
        roomId: 'ROOM01',
        token: 'tok',
        roomKey: 'key',
        game: 'tic-tac-toe',
        queueEnabled: false,
      }),
    );
  });

  it('shows a message when no rooms are open', async () => {
    mockDeps([]);
    const { RoomLobbyScreen } = await import(
      `./RoomLobbyScreen.tsx?${Math.random()}`
    );

    render(
      <RoomLobbyScreen
        identity={identity}
        onRoomReady={() => {}}
        onBack={() => {}}
      />,
    );

    await waitFor(() => expect(screen.getByText(/nenhuma sala/i)).toBeTruthy());
  });

  it('creates a room for the selected game and calls onRoomReady', async () => {
    mockDeps([], {
      createdRoom: { roomId: 'NEWROOM', token: 'tok-2', roomKey: 'key-2' },
    });
    const { RoomLobbyScreen } = await import(
      `./RoomLobbyScreen.tsx?${Math.random()}`
    );
    const onRoomReady = mock(() => {});

    render(
      <RoomLobbyScreen
        identity={identity}
        preselectedGame="tic-tac-toe"
        onRoomReady={onRoomReady}
        onBack={() => {}}
      />,
    );

    await waitFor(() => expect(screen.getByText(/nenhuma sala/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /criar sala/i }));

    await waitFor(() =>
      expect(onRoomReady).toHaveBeenCalledWith({
        roomId: 'NEWROOM',
        token: 'tok-2',
        roomKey: 'key-2',
        game: 'tic-tac-toe',
        queueEnabled: false,
      }),
    );
  });

  it('calls onBack when the back button is pressed', async () => {
    mockDeps([]);
    const { RoomLobbyScreen } = await import(
      `./RoomLobbyScreen.tsx?${Math.random()}`
    );
    const onBack = mock(() => {});

    render(
      <RoomLobbyScreen
        identity={identity}
        onRoomReady={() => {}}
        onBack={onBack}
      />,
    );

    await waitFor(() => expect(screen.getByText(/nenhuma sala/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /voltar/i }));

    expect(onBack).toHaveBeenCalled();
  });

  it('says the room list is unavailable when it fails to load', async () => {
    mockDeps([]);
    globalThis.fetch = Object.assign(
      async () => new Response('', { status: 500 }),
      { preconnect: originalFetch.preconnect },
    );
    const { RoomLobbyScreen } = await import(
      `./RoomLobbyScreen.tsx?${Math.random()}`
    );

    render(
      <RoomLobbyScreen
        identity={identity}
        onRoomReady={() => {}}
        onBack={() => {}}
      />,
    );

    await waitFor(() =>
      expect(screen.getByText(/não foi possível carregar/i)).toBeTruthy(),
    );
    expect(screen.queryByText(/nenhuma sala/i)).toBeNull();
  });

  it('calls onAuthInvalid when the room list returns 401', async () => {
    mockDeps([]);
    globalThis.fetch = Object.assign(
      async () => new Response('', { status: 401 }),
      { preconnect: originalFetch.preconnect },
    );
    const { RoomLobbyScreen } = await import(
      `./RoomLobbyScreen.tsx?${Math.random()}`
    );
    const onAuthInvalid = mock(() => {});

    render(
      <RoomLobbyScreen
        identity={identity}
        onRoomReady={() => {}}
        onAuthInvalid={onAuthInvalid}
        onBack={() => {}}
      />,
    );

    await waitFor(() => expect(onAuthInvalid).toHaveBeenCalledTimes(1));
  });

  it('sends the chosen cards ruleset on createRoom and forwards room ruleset on join', async () => {
    const requests: { path: string; body: Record<string, unknown> }[] = [];
    globalThis.fetch = Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const url = input.toString();
        const body =
          typeof init?.body === 'string'
            ? (JSON.parse(init.body) as Record<string, unknown>)
            : {};
        if (url.endsWith('/activities/rooms/list')) {
          requests.push({ path: 'list', body });
          return new Response(
            JSON.stringify({
              data: [
                {
                  instanceId: 'i1',
                  roomId: 'CARDS1',
                  game: 'cards',
                  ruleset: 'truco-1v1',
                  hostUserId: 'u2',
                  playerCount: 1,
                  spectatorCount: 0,
                  queueDepth: 0,
                  queueEnabled: false,
                  mode: 'multi',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/activities/rooms')) {
          requests.push({ path: 'create', body });
          return new Response(
            JSON.stringify({
              data: { roomId: 'CARDS2', token: 'tok-c', roomKey: 'key-c' },
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/activities/ws-session')) {
          requests.push({ path: 'ws-session', body });
          return new Response(
            JSON.stringify({ data: { token: 'tok-j', roomKey: 'key-j' } }),
            { status: 200 },
          );
        }
        return new Response('', { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );
    mock.module('@/platform/discord/participants', () => ({
      getParticipantDisplayNames: async () => ({}),
    }));

    const { RoomLobbyScreen } = await import(
      `./RoomLobbyScreen.tsx?${Math.random()}`
    );
    const onRoomReady = mock(() => {});

    render(
      <RoomLobbyScreen
        identity={identity}
        preselectedGame="cards"
        preselectedRuleset="truco-1v1"
        onRoomReady={onRoomReady}
        onBack={() => {}}
      />,
    );

    await waitFor(() => expect(screen.getByText(/CARDS1/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /criar sala/i }));

    await waitFor(() =>
      expect(requests.find((r) => r.path === 'create')?.body).toMatchObject({
        game: 'cards',
        ruleset: 'truco-1v1',
      }),
    );

    fireEvent.click(screen.getByText(/CARDS1/i));

    await waitFor(() =>
      expect(requests.find((r) => r.path === 'ws-session')?.body).toMatchObject(
        {
          game: 'cards',
          mode: 'multi',
          roomId: 'CARDS1',
          ruleset: 'truco-1v1',
        },
      ),
    );
  });
});
