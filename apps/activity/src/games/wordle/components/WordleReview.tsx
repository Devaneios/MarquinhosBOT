import { FEEDBACK_COLORS } from '@/games/shared/letterFeedback';
import type { GuessRow } from '@marquinhos/contracts/wordle';
import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadReviewBank, normalizeWord, reviewGame } from '../review';

type Bank = Awaited<ReturnType<typeof loadReviewBank>>;
const button =
  'notch-4 border border-marquinhos-accent/50 bg-marquinhos-accent/10 px-3 py-2 font-semibold text-marquinhos-accent hover:bg-marquinhos-accent/20';
/** Mount only after the winning reveal. */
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
        <ReviewTable
          bank={bank}
          guesses={guesses}
          answer={normalizeWord(answer)}
        />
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

function ReviewTable({
  bank,
  guesses,
  answer,
}: {
  bank: Bank;
  guesses: GuessRow[];
  answer: string;
}) {
  const { t } = useTranslation('wordle');
  const [expanded, setExpanded] = useState<number | null>(null);
  const { rows, extra } = useMemo(
    () =>
      reviewGame(
        [...bank.keys()].sort(),
        answer,
        guesses.map((row) => normalizeWord(row.guess)),
      ),
    [bank, answer, guesses],
  );
  return (
    <div className="space-y-3 px-3 pb-4">
      <p className="text-xs text-marquinhos-text-dim">{t('review.scope')}</p>
      <table className="w-full text-right text-xs tabular-nums">
        <thead className="text-marquinhos-text-dim">
          <tr>
            <th className="text-left">{t('review.guess')}</th>
            <th>{t('review.left')}</th>
            <th>{t('review.eliminated')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <Fragment key={row.guess}>
              <tr className="border-t border-marquinhos-border">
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
                <td>
                  <button
                    type="button"
                    className="min-w-10 py-3 text-right font-bold text-marquinhos-accent underline underline-offset-4"
                    aria-expanded={expanded === i}
                    aria-label={t('review.options', {
                      count: row.remaining.length,
                      word: row.guess,
                    })}
                    onClick={() => setExpanded(expanded === i ? null : i)}
                  >
                    {row.remaining.length.toLocaleString('pt-BR')}
                  </button>
                </td>
                <td>
                  {(row.before - row.remaining.length).toLocaleString('pt-BR')}
                </td>
              </tr>
              {expanded === i && (
                <tr>
                  <td colSpan={3} className="bg-black/20 p-2 text-left">
                    <Possibilities words={row.remaining} bank={bank} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="space-y-1">
        <p>{t('review.win', { count: rows.at(-1)!.before })}</p>
        {extra > 0 && <p>{t('review.extra', { count: extra })}</p>}
      </div>
    </div>
  );
}

const pageSize = 24;

function Possibilities({
  words,
  bank,
}: {
  words: readonly string[];
  bank: Bank;
}) {
  const { t } = useTranslation('wordle');
  const [page, setPage] = useState(0);
  const total = Math.ceil(words.length / pageSize);
  return (
    <>
      <ul className="grid grid-cols-3 gap-1 text-center uppercase sm:grid-cols-4">
        {words.slice(page * pageSize, (page + 1) * pageSize).map((word) => (
          <li key={word} className="rounded bg-white/5 py-1">
            {bank.get(word)}
          </li>
        ))}
      </ul>
      {total > 1 && (
        <div className="mt-2 flex items-center justify-between">
          <button
            type="button"
            className={button + ' disabled:opacity-40'}
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            {t('review.previous')}
          </button>
          <span aria-live="polite">
            {t('review.page', { page: page + 1, total })}
          </span>
          <button
            type="button"
            className={button + ' disabled:opacity-40'}
            disabled={page + 1 === total}
            onClick={() => setPage(page + 1)}
          >
            {t('review.next')}
          </button>
        </div>
      )}
    </>
  );
}
