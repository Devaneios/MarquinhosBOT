import '@/i18n';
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
import { trajectory } from './motion';

it(
  'sends versioned bets, waits for confirmed prizes and restarts after a finished session',
  async () => {
    const send = mock((_message: ActivityMessage) => {});
    let deliver: (message: ActivityMessage) => void;
    const token = mock(async () => ({ token: 'signed', roomKey: 'private' }));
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
        return { connectionState: 'connected', send };
      },
    }));
    const { SlotsGame } = await import('./SlotsGame');
    const identity = {
      userId: 'player',
      guildId: 'guild',
      instanceId: 'instance',
      accessToken: 'test',
    };
    render(
      <MemoryRouter>
        <SlotsGame identity={identity} onAuthInvalid={() => {}} />
      </MemoryRouter>,
    );
    const spin = await screen.findByRole('button', { name: 'Girar' });
    expect(token).toHaveBeenCalledWith({
      game: 'slots',
      mode: 'single',
      identity,
    });
    const update = (payload: unknown) =>
      act(() => deliver({ type: 'slots_state', payload }));
    update({
      coins: 100,
      version: 0,
      total: 0,
      spins: 0,
      last: null,
      finished: false,
    });
    fireEvent.click(screen.getByLabelText('Aumentar aposta'));
    fireEvent.click(spin);
    expect(send).toHaveBeenCalledWith({
      type: 'slots_action',
      payload: { kind: 'spin', bet: 15, version: 0 },
    });
    expect(spin.hasAttribute('disabled')).toBe(true);
    const result = {
      version: 1,
      coins: 115,
      total: 30,
      spins: 1,
      last: { bet: 15, reels: ['🍋', '🍋', '⭐'], multiplier: 2 },
      finished: false,
    };
    update(result);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Girando…');
    expect(screen.getByText('100')).toBeTruthy();
    await waitFor(() => expect(status.textContent).toContain('30 moedas'), {
      container: status,
      timeout: trajectory(2).end + 1000,
    });
    await waitFor(() => expect(spin.hasAttribute('disabled')).toBe(false), {
      container: spin,
      timeout: 1200,
    });
    expect(
      screen.getByRole('img', { name: 'Limão, Limão, Estrela' }),
    ).toBeTruthy();
    expect(screen.getByText('Dois iguais').getAttribute('data-win')).toBe(
      'true',
    );
    expect(screen.getByText('115')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Diminuir aposta'));
    expect(screen.getByRole('status').textContent).toContain('15 × 2');
    expect(screen.queryByText('Encerrar partida')).toBeNull();
    update({ ...result, coins: 5 });
    expect(spin.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByLabelText('Diminuir aposta'));
    expect(spin.hasAttribute('disabled')).toBe(false);
    update({ ...result, coins: 0 });
    expect(spin.hasAttribute('disabled')).toBe(true);
    expect(status.textContent).toContain('Saldo abaixo');
    update({ ...result, version: 2, finished: true });
    fireEvent.click(screen.getByText('Jogar de novo'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'slots_action',
      payload: { kind: 'restart', version: 2 },
    });
  },
  trajectory(2).end + 3000,
);
