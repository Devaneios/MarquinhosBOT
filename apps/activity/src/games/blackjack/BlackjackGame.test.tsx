import { GamePresence } from '@/games/shared/presence/GamePresence';
import '@/i18n';
import games from '@/i18n/locales/pt-BR/games.json';
import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import { act, render, waitFor } from '@testing-library/react';
import { expect, it, mock } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';
import type { TableProps } from './tableScene';

it('sends one confirmed wager and resumes a split without changing the original chip', async () => {
  let board: TableProps;
  mock.module('./BlackjackCanvas', () => ({
    BlackjackCanvas: (props: TableProps) => {
      board = props;
      return null;
    },
  }));
  const presence = mock((_title: string, _summary: string) => {});
  mock.module('@/platform/discord/useRichPresence', () => ({
    useRichPresence: presence,
  }));
  const send = mock((_message: ActivityMessage) => undefined);
  let deliver: (message: ActivityMessage) => void;
  const token = mock(async () => ({ token: 'test', roomKey: 'private' }));
  mock.module('@/games/shared/session/gameSession', () => ({
    fetchWsSessionToken: token,
  }));
  mock.module('@/platform/realtime/colyseus/useColyseusRoom', () => ({
    useColyseusRoom: (
      _game: string,
      _session: unknown,
      _url: string,
      listener: typeof deliver,
    ) => {
      deliver = listener;
      return { send, connectionState: 'connected' };
    },
  }));
  const { BlackjackGame } = await import('./BlackjackGame');
  const identity = {
    userId: 'player',
    guildId: 'guild',
    instanceId: 'instance',
    accessToken: 'token',
  };
  render(
    <MemoryRouter>
      <GamePresence game="blackjack">
        <BlackjackGame identity={identity} onAuthInvalid={() => undefined} />
      </GamePresence>
    </MemoryRouter>,
  );
  await waitFor(() => expect(board).toBeDefined());
  expect(token).toHaveBeenCalledWith({
    game: 'blackjack',
    mode: 'single',
    identity,
  });
  const update = (payload: unknown) =>
    act(() => deliver({ type: 'blackjack_state', payload }));
  const state = {
    baseBet: 20,
    version: 0,
    coins: 100,
    dealer: [],
    hands: [],
    active: null,
    allowed: [],
    history: [],
    stats: {
      rounds: 0,
      wins: 0,
      naturals: 0,
      splitWins: 0,
      best: 0,
      paid: 0,
      staked: 0,
    },
  };
  const bubble = () => board.line;
  const speech = games.blackjack.speech;
  update(state);
  expect(speech.welcome).toContain(bubble()!);
  act(() => board.deal(board.bet));
  act(() => board.deal(board.bet));
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith({
    type: 'blackjack_action',
    payload: { kind: 'deal', version: 0, bet: 20 },
  });
  const hand = {
    ...state,
    version: 1,
    coins: 80,
    active: 0,
    dealer: [9],
    hands: [{ cards: [7, 20], bet: 20, result: null }],
    allowed: ['hit', 'stand', 'double', 'split'],
  };
  update(hand);
  const dealLine = bubble();
  expect(speech.deal).toContain(dealLine!);
  update(hand);
  expect(bubble()).toBe(dealLine);
  expect(board!.hidden).toBe(false);
  expect(board!.state?.allowed).not.toContain('split');
  await waitFor(() => expect(board.locked).toBe(false), { timeout: 3500 });
  expect(board!.hidden).toBeTruthy();
  act(() => board.move('split'));
  expect(send).toHaveBeenLastCalledWith({
    type: 'blackjack_action',
    payload: { kind: 'split', version: 1 },
  });
  update({
    ...hand,
    version: 3,
    coins: 40,
    active: 1,
    hands: [
      { cards: [7, 2, 22], bet: 40, result: null },
      { cards: [20, 0], bet: 20, result: null },
    ],
    allowed: ['hit', 'stand', 'double'],
  });
  update(hand);
  expect(presence).toHaveBeenLastCalledWith(
    'Jogando Blackjack',
    'Mão dividida · jogando a mão 2 de 2',
  );
  expect(board!.status).toContain('mão 2');
  expect(board!.state?.allowed).not.toContain('split');
  expect(board!.state?.hands[1]?.cards).toEqual([20, 0]);
  update({
    ...state,
    version: 4,
    coins: 160,
    dealer: [9, 6],
    history: [{ stake: 60, paid: 120, results: ['win', 'win'] }],
    hands: [
      { cards: [7, 2, 22], bet: 40, result: 'win' },
      { cards: [20, 0], bet: 20, result: 'win' },
    ],
  });
  expect(presence).toHaveBeenLastCalledWith(
    'Jogando Blackjack',
    'Venceu as duas mãos!',
  );
  expect(speech.splitWin).toContain(bubble()!);
  expect(board!.status).toContain('+60');
  expect(board!.bet).toBe(20);
  expect(board!.hidden).toBe(false);
});
