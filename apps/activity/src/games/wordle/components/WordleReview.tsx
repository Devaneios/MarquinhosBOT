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
      className="group/review notch-8 border border-marquinhos-border bg-marquinhos-panel text-sm text-marquinhos-text"
      onToggle={(e) => {
        if (e.currentTarget.open && !bank && status === 'idle')
          void load(answer);
      }}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 font-semibold hover:bg-white/5 focus-visible:outline-offset-[-3px] [&::-webkit-details-marker]:hidden">
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 18 18"
          className="fill-marquinhos-accent"
        >
          <path d="M1 9h4v7H1zM7 2h4v14H7zM13 6h4v10h-4z" />
        </svg>
        {t('review.title')}
        <span
          aria-hidden="true"
          className="ml-auto mr-1 size-2 -translate-y-0.5 rotate-45 border-r-2 border-b-2 border-marquinhos-accent group-open/review:translate-y-0.5 group-open/review:rotate-225"
        />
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
    <div className="space-y-3 px-3 pb-4 sm:px-4">
      <div className="border-l-2 border-marquinhos-accent bg-marquinhos-accent/5 px-3 py-2 text-sm">
        <p>{t('review.win', { count: rows.at(-1)!.before })}</p>
        {extra > 0 && <p>{t('review.extra', { count: extra })}</p>}
      </div>
      <table className="w-full text-right text-xs text-marquinhos-text tabular-nums">
        <thead className="text-marquinhos-text-dim">
          <tr>
            <th className="text-left">{t('review.guess')}</th>
            <th>{t('review.eliminated')}</th>
            <th className="w-20 text-center sm:w-26">{t('review.left')}</th>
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
                        className="grid h-6 w-4 place-items-center rounded-sm font-bold uppercase sm:size-7 sm:text-sm"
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
                <td className="pr-1 sm:pr-4">
                  {(row.before - row.remaining.length).toLocaleString('pt-BR')}
                </td>
                <td className="py-1 pl-2">
                  <button
                    type="button"
                    className="flex min-h-10 w-full items-center justify-center gap-2 rounded border border-marquinhos-accent/25 bg-marquinhos-accent/10 font-bold text-marquinhos-accent hover:bg-marquinhos-accent/20 aria-expanded:bg-marquinhos-accent aria-expanded:text-marquinhos-bg"
                    aria-expanded={expanded === i}
                    aria-label={t('review.options', {
                      count: row.remaining.length,
                      word: row.guess,
                    })}
                    onClick={() => setExpanded(expanded === i ? null : i)}
                  >
                    {row.remaining.length.toLocaleString('pt-BR')}
                    <span
                      aria-hidden="true"
                      className={`size-1.5 border-r-2 border-b-2 ${expanded === i ? 'translate-y-0.5 rotate-225' : '-translate-y-0.5 rotate-45'}`}
                    />
                  </button>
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
      <p className="text-xs leading-relaxed text-marquinhos-text-dim">
        {t('review.scope')}
      </p>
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
  const [query, setQuery] = useState('');
  const search = normalizeWord(query);
  const matches = search
    ? words.filter((word) => word.includes(search))
    : words;
  const total = Math.ceil(matches.length / pageSize);
  return (
    <>
      {words.length > pageSize && (
        <input
          type="search"
          aria-label={t('review.search')}
          placeholder={t('review.search')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
          className="mb-2 w-full rounded border border-marquinhos-border bg-marquinhos-bg px-3 py-2 text-sm placeholder:text-marquinhos-text-dim focus:border-marquinhos-accent"
        />
      )}
      {!matches.length && (
        <p role="status" className="py-2 text-center">
          {t('review.empty')}
        </p>
      )}
      <ul className="grid grid-cols-3 gap-1 text-center uppercase sm:grid-cols-4">
        {matches.slice(page * pageSize, (page + 1) * pageSize).map((word) => (
          <li
            key={word}
            className="rounded bg-white/5 py-1.5 font-medium tracking-wide"
          >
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
