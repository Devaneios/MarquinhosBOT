import '@/i18n';
import { RoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, mock } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';

function installPixiMock() {
  mock.module('pixi.js', () => {
    class Graphics {
      position = { set() {} };
      scale = { set() {} };
      clear() {
        return this;
      }
      moveTo() {
        return this;
      }
      lineTo() {
        return this;
      }
      stroke() {
        return this;
      }
      rect() {
        return this;
      }
      fill() {
        return this;
      }
      roundRect() {
        return this;
      }
      circle() {
        return this;
      }
    }
    class BlurFilter {}
    class Application {
      stage = { addChild() {}, position: { set() {} } };
      renderer = { resize() {} };
      ticker = {
        deltaMS: 16,
        start() {},
        stop() {},
        add() {},
        remove() {},
      };
      async init() {}
      destroy() {}
    }
    return { Application, BlurFilter, Graphics };
  });
}

describe('PongArenaView lobby_state ruleset sync', () => {
  it('updates spectating by userId and requests sync when lobby_config changes ruleset', async () => {
    installPixiMock();
    const { PongArenaView } = await import(`./PongBoard.tsx?${Math.random()}`);

    const send = mock((_msg: ActivityMessage) => {});
    let deliver: ((msg: ActivityMessage) => void) | null = null;

    await act(async () => {
      render(
        <PongArenaView
          resetKey="k1"
          mode="multi"
          sound={false}
          connectionState="connected"
          send={send}
          subscribe={(listener: (msg: ActivityMessage) => void) => {
            deliver = listener;
            return () => {};
          }}
          onMainMenu={() => {}}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      deliver?.({
        type: 'init',
        payload: {
          selfUserId: 'u3',
          side: 'left',
          assignment: { slot: 2, side: 'left', team: 0 },
          config: {
            width: 800,
            height: 480,
            paddleWidth: 14,
            paddleHeight: 84,
            paddleSpeed: 420,
            ballRadius: 8,
            cornerGap: 0,
            protocolVersion: 3,
            ruleset: 'doubles-2v2',
            arena: 'rectangular',
            targetScore: 11,
            bestOf: 1,
          },
          lobby: {
            hostUserId: 'u1',
            started: false,
            config: {
              ruleset: 'doubles-2v2',
              targetScore: 11,
              bestOf: 1,
              ranked: false,
            },
            players: [
              {
                userId: 'u1',
                displayName: 'P1',
                slot: 0,
                side: 'left',
                team: 0,
                connected: true,
                ready: false,
              },
              {
                userId: 'u2',
                displayName: 'P2',
                slot: 1,
                side: 'right',
                team: 1,
                connected: true,
                ready: false,
              },
              {
                userId: 'u3',
                displayName: 'P3',
                slot: 2,
                side: 'left',
                team: 0,
                connected: true,
                ready: false,
              },
            ],
            spectators: [],
          },
        },
      });
    });

    expect(screen.queryByText('ASSISTINDO')).toBeNull();
    expect(send).not.toHaveBeenCalled();

    // Host switches ruleset from doubles-2v2 to classic-1v1; u3 becomes spectator.
    await act(async () => {
      deliver?.({
        type: 'lobby_state',
        payload: {
          hostUserId: 'u1',
          started: false,
          config: {
            ruleset: 'classic-1v1',
            targetScore: 11,
            bestOf: 1,
            ranked: true,
          },
          players: [
            {
              userId: 'u1',
              displayName: 'P1',
              slot: 0,
              side: 'left',
              team: 0,
              connected: true,
              ready: false,
            },
            {
              userId: 'u2',
              displayName: 'P2',
              slot: 1,
              side: 'right',
              team: 1,
              connected: true,
              ready: false,
            },
          ],
          spectators: ['u3'],
        },
      });
    });

    expect(screen.getByText('ASSISTINDO')).toBeTruthy();
    expect(send).toHaveBeenCalledWith({ type: 'sync' });
  });

  it('keeps PongRoomBoard mounted without resetting lobby when roomState updates context identity', async () => {
    installPixiMock();
    const { PongRoomBoard } = await import(
      `./PongRoomBoard.tsx?${Math.random()}`
    );

    const send = mock((_msg: ActivityMessage) => {});
    let deliver: ((msg: ActivityMessage) => void) | null = null;
    const subscribe = (listener: (msg: ActivityMessage) => void) => {
      deliver = listener;
      return () => {};
    };

    const makeCtx = (spectatorCount: number) => ({
      send,
      connectionState: 'connected' as const,
      role: 'player' as const,
      currentUserId: 'u1',
      isHost: true,
      subscribe,
      roomState: {
        game: 'pong' as const,
        hostUserId: 'u1',
        queueEnabled: false,
        matchInProgress: false,
        members: [
          { userId: 'u1', role: 'player' as const },
          ...Array.from({ length: spectatorCount }, (_, i) => ({
            userId: `spec-${i}`,
            role: 'spectator' as const,
          })),
        ],
      },
    });

    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(
        <MemoryRouter>
          <RoomConnectionContext.Provider value={makeCtx(0)}>
            <PongRoomBoard />
          </RoomConnectionContext.Provider>
        </MemoryRouter>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      deliver?.({
        type: 'init',
        payload: {
          selfUserId: 'u1',
          side: 'left',
          assignment: { slot: 0, side: 'left', team: 0 },
          config: {
            width: 800,
            height: 480,
            paddleWidth: 14,
            paddleHeight: 84,
            paddleSpeed: 420,
            ballRadius: 8,
            cornerGap: 0,
            protocolVersion: 3,
            ruleset: 'classic-1v1',
            arena: 'rectangular',
            targetScore: 11,
            bestOf: 1,
          },
          lobby: {
            hostUserId: 'u1',
            started: false,
            config: {
              ruleset: 'classic-1v1',
              targetScore: 11,
              bestOf: 1,
              ranked: false,
            },
            players: [
              {
                userId: 'u1',
                displayName: 'P1',
                slot: 0,
                side: 'left',
                team: 0,
                connected: true,
                ready: false,
              },
            ],
            spectators: [],
          },
        },
      });
    });

    expect(screen.getByText('SALA PONG')).toBeTruthy();

    // Update roomState (new ctx object identity, same stable `subscribe`).
    await act(async () => {
      view.rerender(
        <MemoryRouter>
          <RoomConnectionContext.Provider value={makeCtx(1)}>
            <PongRoomBoard />
          </RoomConnectionContext.Provider>
        </MemoryRouter>,
      );
      await Promise.resolve();
    });

    expect(screen.getByText('SALA PONG')).toBeTruthy();
  });
});
