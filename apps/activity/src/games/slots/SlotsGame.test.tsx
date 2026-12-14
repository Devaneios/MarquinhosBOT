import { GamePresence } from '@/games/shared/presence/GamePresence';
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
    const presence = mock((_title: string, _summary: string) => {});
    mock.module('@/platform/discord/useRichPresence', () => ({
      useRichPresence: presence,
    }));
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
        <GamePresence game="slots">
          <SlotsGame identity={identity} onAuthInvalid={() => {}} />
        </GamePresence>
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
      history: [],
      wagered: 0,
      waitMs: 0,
      spins: 0,
      best: 0,
      wins: 0,
      last: null,
      finished: false,
    });
    fireEvent.click(screen.getByRole('button', { name: '25' }));
    expect(screen.getByText('1500')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '10' }));
    fireEvent.click(screen.getByLabelText('Aumentar aposta'));
    fireEvent.keyDown(window, { code: 'Space', repeat: true });
    expect(send).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { code: 'Space' });
    expect(send).toHaveBeenCalledWith({
      type: 'slots_action',
      payload: { kind: 'spin', bet: 15, version: 0 },
    });
    expect(spin.hasAttribute('disabled')).toBe(true);
    const result = {
      version: 1,
      coins: 115,
      total: 30,
      wagered: 15,
      waitMs: 750,
      history: [{ bet: 15, reels: ['🍋', '🍋', '⭐'], multiplier: 2 }],
      spins: 1,
      best: 30,
      wins: 1,
      last: { bet: 15, reels: ['🍋', '🍋', '⭐'], multiplier: 2 },
      finished: false,
    };
    update(result);
    expect(presence).toHaveBeenLastCalledWith(
      'Jogando Caça-níqueis',
      'Girando os rolos',
    );
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Girando…');
    // The same snapshot may arrive during the roll after reconnecting.
    update(result);
    expect(status.textContent).toBe('Girando…');
    expect(send).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Rápido' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(screen.getByLabelText('100')).toBeTruthy();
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
    expect(
      screen.getByText('Dois iguais').parentElement!.getAttribute('data-win'),
    ).toBe('true');
    expect(presence).toHaveBeenLastCalledWith(
      'Jogando Caça-níqueis',
      'Acertou um par · 2×',
    );
    expect(screen.getByText('115')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Diminuir aposta'));
    expect(screen.getByRole('status').textContent).toContain('15 × 2');
    expect(status.textContent).toContain('+15');
    expect(screen.getByText('Últimos giros')).toBeTruthy();
    update({ ...result, waitMs: 2000 });
    expect(status.textContent).toContain('Aguarde 2 s');
    expect(spin.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByLabelText('Som'));
    expect(screen.getByLabelText('Som').getAttribute('aria-pressed')).toBe(
      'true',
    );
    update({ ...result, waitMs: 0, coins: 5 });
    expect(spin.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByLabelText('Diminuir aposta'));
    expect(spin.hasAttribute('disabled')).toBe(false);
    update({ ...result, waitMs: 0, coins: 0 });
    expect(spin.hasAttribute('disabled')).toBe(true);
    expect(status.textContent).toContain('Saldo abaixo');
    expect(status.textContent).toContain('+15');
    fireEvent.click(screen.getByText('Encerrar partida'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'slots_action',
      payload: { kind: 'stop', version: 1 },
    });
    update({ ...result, version: 2, finished: true });
    fireEvent.click(screen.getByText('Jogar de novo'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'slots_action',
      payload: { kind: 'restart', version: 2 },
    });
  },
  trajectory(2).end + 3000,
);
