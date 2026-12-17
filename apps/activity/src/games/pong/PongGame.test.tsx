import '@/i18n';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PongGame } from './PongGame';

const identity: DiscordIdentity = {
  userId: 'u1',
  guildId: 'g1',
  instanceId: 'i1',
  accessToken: 'acc',
};

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="loc">{`${location.pathname}${location.search}`}</div>
  );
}

describe('PongGame multiplayer routing', () => {
  it('routes vsPlayer through /rooms instead of direct multi ws-session', () => {
    render(
      <MemoryRouter initialEntries={['/games/pong/mode']}>
        <Routes>
          <Route
            path="/games/pong/*"
            element={<PongGame identity={identity} onAuthInvalid={() => {}} />}
          />
          <Route path="/rooms" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('VS JOGADOR'));
    expect(screen.getByTestId('loc').textContent).toMatch(
      /^\/rooms\?create=pong&ruleset=/,
    );
  });
});
