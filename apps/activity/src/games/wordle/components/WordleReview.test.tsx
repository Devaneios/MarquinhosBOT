import '@/i18n';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, mock } from 'bun:test';
import { WordleReview } from './WordleReview';

mock.module('virtual:wordle-review-5', () => ({
  default: { answers: ['termo', 'carta', 'parta'], extra: ['pista'] },
}));

it('branches from a solved board, validates guesses and restores the recorded rows', async () => {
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
  fireEvent.click(
    await screen.findByRole('button', { name: /no lugar de carta/ }),
  );
  expect(screen.getByText('Eliminadas')).toBeTruthy();
  expect(
    screen
      .getAllByRole('cell')
      .slice(1, 3)
      .map((cell) => cell.textContent),
  ).toEqual(['2', '1']);
  const submit = (value: string) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value } });
    fireEvent.click(screen.getByText('Simular palpite'));
  };
  submit('TERMO');
  expect(screen.getByRole('alert').textContent).toContain('já tentou');
  submit('zzzzz');
  expect(screen.getByRole('alert').textContent).toContain('válida');
  submit('pista');
  submit('carta');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getAllByText('Trocar')).toHaveLength(3);
  fireEvent.click(screen.getByText('Voltar à partida'));
  expect(screen.getAllByText('Trocar')).toHaveLength(2);
});
