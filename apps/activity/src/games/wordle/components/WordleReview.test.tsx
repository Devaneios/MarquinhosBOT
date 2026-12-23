import '@/i18n';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, mock } from 'bun:test';
import { WordleReview } from './WordleReview';

mock.module('virtual:wordle-review-5', () => ({
  default: [
    'termo',
    'carta',
    'párta',
    'parta',
    ...Array.from(
      { length: 26 },
      (_, i) => 'zzrt' + String.fromCharCode(97 + i),
    ),
  ],
}));

it('opens, pages and collapses the matching words for each guess', async () => {
  render(
    <WordleReview
      guesses={[
        { guess: 'termo', feedback: [] },
        { guess: 'carta', feedback: [] },
      ]}
    />,
  );
  const details = screen.getByText(/Analisar partida/).closest('details')!;
  await act(async () => {
    details.open = true;
    fireEvent(details, new Event('toggle'));
  });
  const first = await screen.findByRole('button', {
    name: /possibilidades após termo/,
  });
  fireEvent.click(first);
  expect(screen.getAllByRole('listitem')).toHaveLength(24);
  expect(screen.getByText('párta')).toBeTruthy();
  expect(screen.getByText('carta')).toBeTruthy();
  fireEvent.click(screen.getByText('Próxima'));
  expect(screen.getByText('zzrtz')).toBeTruthy();
  fireEvent.click(screen.getByText('Anterior'));
  expect(screen.getByText('párta')).toBeTruthy();
  const search = screen.getByRole('searchbox');
  fireEvent.change(search, { target: { value: 'PARTA' } });
  expect(
    screen.getAllByRole('listitem').map((item) => item.textContent),
  ).toEqual(['párta']);
  fireEvent.change(search, { target: { value: 'zzz' } });
  expect(screen.getByText('Nenhuma palavra encontrada.')).toBeTruthy();
  const last = screen.getByRole('button', {
    name: '1 possibilidade após carta',
  });
  fireEvent.click(last);
  expect(screen.getAllByRole('listitem').map((el) => el.textContent)).toEqual([
    'carta',
  ]);
  expect(first.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(last);
  expect(screen.queryByRole('list')).toBeNull();
});
