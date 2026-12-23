import { FEEDBACK_COLORS } from '@/games/shared/letterFeedback';
import type { GuessRow } from '@marquinhos/contracts/wordle';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadReviewBank, normalizeWord, reviewGame } from '../review';

type Bank = Awaited<ReturnType<typeof loadReviewBank>>;
const button =
  'notch-4 border border-marquinhos-accent/50 bg-marquinhos-accent/10 px-3 py-2 font-semibold text-marquinhos-accent hover:bg-marquinhos-accent/20';
const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 2,
});

/** Mount only after the winning reveal. Simulated guesses never enter the session. */
export function WordleReview({ guesses }: { guesses: GuessRow[] }) {
  const { t } = useTranslation('wordle');
  const [bank, setBank] = useState<Bank>();
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const answer = guesses.at(-1)?.guess;
  if (!answer) return null;
  async function load(word: string) {
    setStatus('loading');
    try {
      setBank(await loadReviewBank(word));
      setStatus('idle');
    } catch {
      setStatus('error');
    }
  }
  return (
    <details
      className="notch-6 w-full max-w-2xl border border-marquinhos-border bg-black/20 text-sm text-marquinhos-text sm:w-120"
      onToggle={(e) => {
        if (e.currentTarget.open && !bank && status === 'idle')
          void load(answer);
      }}
    >
      <summary className="cursor-pointer px-4 py-3 font-semibold text-marquinhos-accent">
        {t('review.title')}
      </summary>
      {bank ? (
        <Replay bank={bank} guesses={guesses} answer={normalizeWord(answer)} />
      ) : status === 'error' ? (
        <button
          type="button"
          className={button}
          onClick={() => void load(answer)}
        >
          {t('review.retry')}
        </button>
      ) : (
        status === 'loading' && (
          <p role="status" className="p-3">
            {t('review.loading')}
          </p>
        )
      )}
    </details>
  );
}

function Replay({
  bank,
  guesses,
  answer,
}: {
  bank: Bank;
  guesses: GuessRow[];
  answer: string;
}) {
  const { t } = useTranslation('wordle');
  const [branch, setBranch] = useState<string[] | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const words = useMemo(
    () => branch ?? guesses.map((row) => normalizeWord(row.guess)),
    [branch, guesses],
  );
  const { rows, best, extra } = useMemo(
    () => reviewGame(bank.answers, answer, words),
    [bank, answer, words],
  );
  const solved = words.at(-1) === answer;
  function change(next: string[] | null) {
    setBranch(next);
    setInput('');
    setError('');
  }
  return (
    <div className="space-y-3 px-3 pb-4">
      <p className="text-xs text-marquinhos-text-dim">{t('review.scope')}</p>
      {branch && (
        <div className="flex items-center justify-between">
          <strong>{t('review.simulation')}</strong>
          <button type="button" className={button} onClick={() => change(null)}>
            {t('review.restore')}
          </button>
        </div>
      )}
      <table className="w-full text-right text-xs tabular-nums">
        <thead className="text-marquinhos-text-dim">
          <tr>
            <th className="text-left">{t('review.guess')}</th>
            <th>{t('review.left')}</th>
            <th>{t('review.average')}</th>
            <th>{t('review.try')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.guess} className="border-t border-marquinhos-border">
              <td className="py-2 text-left">
                <span className="inline-flex gap-0.5">
                  {row.feedback.map((state, j) => (
                    <span
                      key={j}
                      className="grid h-6 w-4 place-items-center rounded-sm font-bold uppercase sm:w-6"
                      style={{
                        backgroundColor: FEEDBACK_COLORS[state].bg,
                        color: FEEDBACK_COLORS[state].text,
                      }}
                      aria-label={row.guess[j] + ' ' + t('review.' + state)}
                    >
                      {row.guess[j]}
                    </span>
                  ))}
                </span>
              </td>
              <td>{row.after.toLocaleString('pt-BR')}</td>
              <td
                className={
                  row === best ? 'font-bold text-marquinhos-accent' : ''
                }
              >
                {percent.format(row.expectedReduction)}
              </td>
              <td>
                <button
                  type="button"
                  className="px-1 py-2 text-marquinhos-accent underline"
                  aria-label={t('review.replace', { word: row.guess })}
                  onClick={() => change(words.slice(0, i))}
                >
                  {t('review.swap')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div aria-live="polite" className="space-y-1">
        {solved && <p>{t('review.win', { count: rows.at(-1)!.before })}</p>}
        {extra > 0 && <p>{t('review.extra', { count: extra })}</p>}
        {best && (
          <p>
            {t('review.best', {
              word: best.guess.toUpperCase(),
              average: percent.format(best.expectedReduction),
              actual: percent.format(1 - best.after / best.before),
            })}
          </p>
        )}
      </div>
      {branch && !solved && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const guess = normalizeWord(input);
            if (!bank.valid.has(guess))
              return setError(t('review.invalid', { count: answer.length }));
            if (words.includes(guess)) return setError(t('review.duplicate'));
            change([...words, guess]);
          }}
        >
          <label className="block">
            {t('review.next', {
              attempt: words.length + 1,
              count: answer.length,
            })}
            <input
              autoComplete="off"
              className="mt-1 block w-full rounded border border-marquinhos-border bg-black/30 p-2 uppercase tracking-widest"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setError('');
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className={button} type="submit">
            {t('review.submit')}
          </button>
        </form>
      )}
      <p className="text-xs text-marquinhos-text-dim">{t('review.help')}</p>
    </div>
  );
}
