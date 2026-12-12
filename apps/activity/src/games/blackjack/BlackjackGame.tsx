import type { GameProps } from '@/games/GameModule';
import type { WsSession } from '@/games/shared/session/gameSession';
import { useGameSession } from '@/games/shared/session/useGameSession';
import {
  ConnectingScreen,
  ErrorScreen,
  GameHeader,
} from '@/games/shared/shell';
import { colyseusUrl } from '@/platform/api/apiBase';
import { useColyseusRoom } from '@/platform/realtime/colyseus/useColyseusRoom';
import { useNavigateHome } from '@/shared/motion/transitions';
import {
  chips,
  serverMessageSchema,
  type BlackjackAction,
  type BlackjackState,
} from '@marquinhos/contracts/activity/games/blackjack';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BettingSpot } from './BettingSpot';
import './blackjack.css';
import { Cards } from './Cards';
import { outcome, type Cue } from './dealerSpeech';
import { useDealerSpeech } from './useDealerSpeech';
import { useRoundPlayback } from './useRoundPlayback';

const signed = (n: number) => (n > 0 ? '+' + n : String(n));

export function BlackjackGame({ identity, onAuthInvalid }: GameProps) {
  const home = useNavigateHome();
  const result = useGameSession('blackjack', identity, 'single', onAuthInvalid);
  if (result.status === 'error')
    return (
      <ErrorScreen
        message={result.error}
        onRetryAuth={onAuthInvalid}
        onBack={() => home()}
      />
    );
  if (result.status === 'connecting')
    return (
      <ConnectingScreen subtitleKey="connectingSubtitle" subtitleNs="common" />
    );
  return (
    <Table
      session={result.session}
      key={result.session.token}
      back={() => home()}
    />
  );
}

function Table({ session, back }: { session: WsSession; back: () => void }) {
  const { t } = useTranslation('games', { keyPrefix: 'blackjack' });
  const [confirmed, setConfirmed] = useState<BlackjackState>();
  const [bet, setBet] = useState<(typeof chips)[number]>(20);
  const [pending, setPending] = useState(false);
  const requested = useRef<BlackjackAction | undefined>(undefined);
  const { line, face, speak } = useDealerSpeech(
    !!confirmed && !pending,
    confirmed?.active != null,
  );
  const playback = useRoundPlayback(speak);
  const frame = playback.frame;
  const state = frame?.table ?? confirmed;
  const [error, setError] = useState('');
  const [fast, setFast] = useState(() => {
    try {
      return localStorage.getItem('blackjack.fast') === 'true';
    } catch {
      return false;
    }
  });
  const { send, connectionState } = useColyseusRoom(
    'blackjack',
    session,
    colyseusUrl(),
    (raw) => {
      const msg = parseMessage(serverMessageSchema, raw);
      if (!msg) return;
      if (msg.type === 'action_rejected') {
        playback.stop();
        setPending(false);
        requested.current = undefined;
        setError(msg.payload.error);
        speak('rejected');
        return;
      }
      const next = msg.payload;
      if (confirmed && next.version < confirmed.version) return;
      const action = requested.current;
      requested.current = undefined;
      setConfirmed(next);
      setPending(false);
      setError('');
      if (!confirmed) {
        setBet(next.baseBet);
        speak(
          next.active !== null
            ? 'resume'
            : next.coins < 10
              ? 'empty'
              : next.coins < next.baseBet
                ? 'low'
                : 'welcome',
        );
      } else if (next.version > confirmed.version) {
        const cues: Cue[] = [];
        playback.stop();
        if (next.active === null) {
          cues.push(outcome(next));
          if (next.coins < 10) cues.push('empty');
          else if (next.coins < bet) cues.push('low');
        } else if (next.active === 1 && confirmed.active !== 1)
          cues.push('next');
        if (action && next.version === action.version + 1 && !document.hidden) {
          if (!fast) {
            playback.start(confirmed, next, action, cues);
            return;
          }
          if (!cues.length) cues.push(action.kind);
        }
        const [first, ...rest] = cues;
        if (first) speak(first, ...rest);
      } else if (
        !frame &&
        next.coins !== confirmed.coins &&
        next.active === null &&
        next.coins < bet
      ) {
        speak(next.coins < 10 ? 'empty' : 'low');
      }
    },
  );
  useEffect(() => {
    if (state && !pending) return;
    const timer = setInterval(() => send({ type: 'blackjack_sync' }), 3500);
    return () => clearInterval(timer);
  }, [state, pending, send]);
  const locked =
    !!frame || !state || pending || connectionState !== 'connected';
  function act(action: BlackjackAction) {
    if (locked) return;
    requested.current = action;
    setPending(true);
    setError('');
    send({ type: 'blackjack_action', payload: action });
  }
  const active = state?.active ?? null;
  const finished = active === null && !!state?.history[0];
  const previous = state?.history[0];
  const net = finished && previous ? previous.paid - previous.stake : 0;
  const stake = state?.hands.length
    ? state.hands.reduce((sum, h) => sum + h.bet, 0)
    : bet;
  const coins = state?.coins ?? 0;
  const lost =
    connectionState === 'error' || connectionState === 'disconnected';
  const stats = state?.stats;
  function status() {
    if (lost) return t('lost');
    if (error) return error;
    if (!state || pending) return t('waiting');
    if (frame && frame.phase !== 'reaction') return t(frame.phase);
    if (active !== null)
      return state.hands.length === 2
        ? t('turn', { n: active + 1 })
        : t('choose');
    if (finished && previous)
      return previous.results.map((r) => t(r)).join(' · ') + '  ' + signed(net);
    return t('start');
  }
  function move(kind: BlackjackState['allowed'][number]) {
    return {
      disabled: locked || !state?.allowed.includes(kind),
      onClick: () => state && act({ kind, version: state.version }),
    };
  }
  const canSplit = state?.allowed.includes('split');
  return (
    <div className="bj-page">
      <GameHeader titleKey="blackjack.name" titleNs="games" onBack={back} />
      <main>
        <div className="bj-layout" data-fast={fast}>
          <div className="bj-board">
            <div className="bj-dialogue" aria-live="off">
              {!lost && line && (
                <div className="bj-bubble" key={line}>
                  {line}
                </div>
              )}
            </div>
            <div className="bj-score">
              <span>
                {t('balance')}
                <b>{state ? coins : '—'}</b>
              </span>
              <img
                src={
                  lost
                    ? '/blackjack.svg#worried'
                    : face === 'smile'
                      ? '/blackjack.svg'
                      : '/blackjack.svg#' + face
                }
                alt=""
                data-mood={net > 0 ? 'win' : net < 0 ? 'loss' : 'idle'}
                key={stats?.rounds}
              />
              <span>
                {active === null ? t('bet') : t('inPlay')}
                <b>{active === null ? bet : stake}</b>
              </span>
            </div>
            <div
              className="bj-felt"
              data-clearing={finished && pending}
              data-round={
                finished || frame?.phase === 'dealerTurn' ? 'done' : 'live'
              }
            >
              <button
                className="bj-bank"
                {...move('double')}
                hidden={active === null}
              >
                <i />
                <i />
                <i />
                {t('double')}
              </button>
              <button
                className="bj-shoe"
                {...move('hit')}
                hidden={active === null}
              >
                {t('hit')}
              </button>
              <Cards
                label={t('dealer')}
                cards={state?.dealer ?? []}
                hidden={frame?.hidden ?? active !== null}
              />
              <div className="bj-line">
                <span role="status" data-profit={net > 0}>
                  {status()}
                </span>
              </div>
              <div className="bj-players" data-pair={canSplit}>
                {state?.hands.length ? (
                  state.hands.map((h, i) => (
                    <section key={i} data-playing={active === i}>
                      <Cards
                        cards={h.cards}
                        label={
                          state.hands.length === 1
                            ? t('you')
                            : t('hand', { n: i + 1 })
                        }
                      />
                      {canSplit && (
                        <button className="bj-split" {...move('split')}>
                          {t('split')}
                        </button>
                      )}
                      <div className="bj-stake" data-outcome={h.result}>
                        <i key={h.bet + String(h.result)} />
                        {h.bet} {h.result && t(h.result)}
                      </div>
                    </section>
                  ))
                ) : (
                  <Cards label={t('you')} cards={[]} />
                )}
              </div>
              {active === null ? (
                <BettingSpot
                  bet={bet}
                  coins={coins}
                  locked={locked}
                  finished={finished}
                  select={(value) => {
                    if (value !== bet) speak('chip');
                    setBet(value);
                  }}
                  deal={(value) =>
                    state &&
                    act({ kind: 'deal', bet: value, version: state.version })
                  }
                />
              ) : (
                <button className="bj-stand" {...move('stand')}>
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    shapeRendering="crispEdges"
                  >
                    <path
                      fill="#241727"
                      d="M4 11V4h4V1h4V0h4v3h4v14h-2v3h-2v3H8v-3H6v-2H4v-2H2v-3H0V9h3v2z"
                    />
                    <path
                      fill="#ffe4a1"
                      d="M5 5h2v7h2V2h2v9h2V1h2v10h2V4h2v12h-2v3h-2v2H9v-2H7v-2H5v-2H3v-3H1v-2h2v2h2z"
                    />
                    <path fill="#be7039" d="M8 14h7v1H9v2H8zm2 5h5v2h-5z" />
                  </svg>
                  {t('stand')}
                </button>
              )}
              {state && active === null && coins < bet && (
                <p>{coins < 10 ? t('empty') : t('lower')}</p>
              )}
            </div>
          </div>
          <div className="bj-panel">
            <div className="bj-options">
              <button
                aria-pressed={fast}
                disabled={!!frame || pending}
                onClick={() => {
                  setFast(!fast);
                  try {
                    localStorage.setItem('blackjack.fast', String(!fast));
                  } catch {
                    /* Optional in embedded clients. */
                  }
                }}
              >
                {t('fast')}
              </button>
              <button
                disabled={locked}
                onClick={() => {
                  setPending(true);
                  send({ type: 'blackjack_sync' });
                }}
              >
                {t('refresh')}
              </button>
            </div>
            <details>
              <summary>{t('rules')}</summary>
              <h3>{t('pays')}</h3>
              <p>{t('controls')}</p>
              <p>{t('rulesText')}</p>
              <p>{t('splitText')}</p>
              <p>{t('resume')}</p>
            </details>
            {stats && state && (
              <details>
                <summary>{t('records')}</summary>
                <p>
                  {t('stats', {
                    ...stats,
                    net: signed(stats.paid - stats.staked),
                  })}
                </p>
                <h3>{t('awards')}</h3>
                {(
                  [
                    ['first', stats.wins],
                    ['ace', stats.naturals],
                    ['two', stats.splitWins],
                  ] as const
                ).map(([key, count]) => (
                  <p key={key}>
                    {count ? '★' : '☆'} {t(key)}
                  </p>
                ))}
                <h3>{t('history')}</h3>
                {!state.history.length && <p>{t('none')}</p>}
                {state.history.map((entry, i) => (
                  <p key={stats.rounds - i}>
                    {entry.results.map((r) => t(r)).join(' / ')} · {entry.stake}{' '}
                    → {entry.paid} <b>{signed(entry.paid - entry.stake)}</b>
                  </p>
                ))}
              </details>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
