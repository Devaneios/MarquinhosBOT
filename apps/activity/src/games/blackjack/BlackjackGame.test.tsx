import '@/i18n';
import games from '@/i18n/locales/pt-BR/games.json';
import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { expect, it, mock } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';

it('sends one confirmed wager and resumes a split without changing the original chip', async () => {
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
      <BlackjackGame identity={identity} onAuthInvalid={() => undefined} />
    </MemoryRouter>,
  );
  await screen.findByText('Apostar 20');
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
  const bubble = () => document.querySelector('.bj-bubble')?.textContent;
  const speech = games.blackjack.speech;
  update(state);
  expect(speech.welcome).toContain(bubble()!);
  fireEvent.click(screen.getByText('Apostar 20'));
  fireEvent.click(screen.getByText('Apostar 20'));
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
  expect(screen.queryByLabelText('Carta fechada')).toBeNull();
  expect(screen.getByText('Dividir').hasAttribute('disabled')).toBe(true);
  await waitFor(
    () =>
      expect(screen.getByText('Dividir').hasAttribute('disabled')).toBe(false),
    { timeout: 3500 },
  );
  expect(screen.getByLabelText('Carta fechada')).toBeTruthy();
  fireEvent.click(screen.getByText('Dividir'));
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
  expect(screen.getByRole('status').textContent).toContain('mão 2');
  expect(screen.getByText('Dividir').hasAttribute('disabled')).toBe(true);
  expect(screen.getByText('9 / 19')).toBeTruthy();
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
  expect(speech.splitWin).toContain(bubble()!);
  expect(screen.getByRole('status').textContent).toContain('+60');
  expect(screen.getByText('Jogar por 20')).toBeTruthy();
  expect(screen.queryByLabelText('Carta fechada')).toBeNull();
});
