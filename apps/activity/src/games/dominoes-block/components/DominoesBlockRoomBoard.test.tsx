import '@/i18n';
import { RoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import type { DominoesClientState } from '@marquinhos/contracts/activity/games/dominoesBlock';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, mock } from 'bun:test';

mock.module('../rendering/DominoesBlockCanvas', () => ({
  DominoesBlockCanvas: () => null,
}));

const { DominoesBlockRoomBoard } = await import(
  `./DominoesBlockRoomBoard.tsx?${Math.random()}`
);

function makeState(
  overrides: Partial<DominoesClientState> = {},
): DominoesClientState {
  return {
    players: ['me', 'opp'],
    handCounts: { me: 5, opp: 5 },
    hand: [{ a: 1, b: 2 }],
    boneyard: 14,
    chain: [{ a: 6, b: 6 }],
    leftEnd: 6,
    rightEnd: 6,
    currentPlayer: 'me',
    winner: null,
    winners: null,
    blocked: false,
    pipTotals: null,
    ...overrides,
  };
}

function baseValue(
  overrides: Partial<
    NonNullable<React.ContextType<typeof RoomConnectionContext>>
  >,
) {
  return {
    send: mock(() => {}),
    connectionState: 'connected' as const,
    role: 'player' as const,
    currentUserId: 'me',
    subscribe: () => () => {},
    isHost: false,
    roomState: {
      game: 'dominoes-block' as const,
      hostUserId: 'me',
      queueEnabled: false,
      matchInProgress: true,
      members: [
        { userId: 'me', role: 'player' as const },
        { userId: 'opp', role: 'player' as const },
      ],
    },
    ...overrides,
  };
}

describe('DominoesBlockRoomBoard controls', () => {
  it('enables Pass on the seated player turn and sends pass', async () => {
    const send = mock(() => {});
    let deliver:
      ((message: { type: string; payload?: unknown }) => void) | null = null;
    render(
      <RoomConnectionContext.Provider
        value={baseValue({
          send,
          subscribe: (cb) => {
            deliver = cb;
            return () => {};
          },
        })}
      >
        <DominoesBlockRoomBoard />
      </RoomConnectionContext.Provider>,
    );

    await act(async () => {
      deliver?.({ type: 'state', payload: makeState() });
    });

    const passButton = screen.getByRole('button', { name: 'PASSAR' });
    expect((passButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(passButton);
    expect(send).toHaveBeenCalledWith({ type: 'pass' });
  });

  it('shows Rematch button for seated players on match over and sends restart', async () => {
    const send = mock(() => {});
    let deliver:
      ((message: { type: string; payload?: unknown }) => void) | null = null;
    render(
      <RoomConnectionContext.Provider
        value={baseValue({
          send,
          subscribe: (cb) => {
            deliver = cb;
            return () => {};
          },
        })}
      >
        <DominoesBlockRoomBoard />
      </RoomConnectionContext.Provider>,
    );

    await act(async () => {
      deliver?.({
        type: 'state',
        payload: makeState({ winner: 'me', winners: ['me'] }),
      });
    });

    const rematch = screen.getByRole('button', { name: 'JOGAR NOVAMENTE' });
    fireEvent.click(rematch);
    expect(send).toHaveBeenCalledWith({ type: 'restart' });
  });
});
