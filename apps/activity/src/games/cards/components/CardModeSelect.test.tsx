import '@/i18n';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { CardModeSelect } from './CardModeSelect';

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="loc">{`${location.pathname}${location.search}`}</div>
  );
}

describe('CardModeSelect', () => {
  it('routes truco modes to /rooms with the chosen ruleset', () => {
    render(
      <MemoryRouter initialEntries={['/games/cards']}>
        <Routes>
          <Route path="/games/cards" element={<CardModeSelect />} />
          <Route path="/rooms" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('TRUCO 1X1'));
    expect(screen.getByTestId('loc').textContent).toBe(
      '/rooms?create=cards&ruleset=truco-1v1',
    );
  });
});
