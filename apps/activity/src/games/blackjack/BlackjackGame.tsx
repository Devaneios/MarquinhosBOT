import type { GameProps } from '@/games/GameModule';
import {
  useGameStatus,
  type Status,
} from '@/games/shared/presence/useGameStatus';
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
  serverMessageSchema,
  type BlackjackAction,
  type BlackjackState,
} from '@marquinhos/contracts/activity/games/blackjack';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BlackjackCanvas } from './BlackjackCanvas';
import './blackjack.css';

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
  const [selectionVersion, setSelectionVersion] = useState<number>();
  const [bet, setBet] = useState(5);
  const [panel, setPanel] = useState<'rules' | 'records' | null>(null);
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
            : next.coins < 5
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
          if (next.coins < 5) cues.push('empty');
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
        speak(next.coins < 5 ? 'empty' : 'low');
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
    setPanel(null);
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
  function presence(): Status {
    if (!state) return 'connecting';
    if (panel) return panel;
    if (frame && frame.phase !== 'reaction')
      return frame.phase === 'dealerTurn'
        ? 'dealer'
        : frame.phase === 'dealing'
          ? 'deal'
          : 'moving';
    if (pending) return active === null ? 'deal' : 'moving';
    if (active !== null)
      return state.hands.length === 2 ? ['split', active + 1] : 'decision';
    if (!previous || selectionVersion === state.version) return 'chips';
    const [first, second] = previous.results;
    if (second && second !== first) return 'mixed';
    if (first === 'natural') return 'natural';
    if (first === 'push') return 'push';
    if (first === 'loss') return 'house';
    return second ? 'doubleWin' : 'beat';
  }
  useGameStatus(presence(), connectionState);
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
  return (
    <div className="bj-page">
      <GameHeader titleKey="blackjack.name" titleNs="games" onBack={back} />
      <main>
        <div className="bj-layout">
          <BlackjackCanvas
            state={state}
            locked={locked}
            fast={fast}
            selected={
              !!state && selectionVersion === state.version && coins >= bet
            }
            bet={bet}
            stake={stake}
            hidden={frame?.hidden ?? active !== null}
            status={status()}
            net={net}
            line={lost ? undefined : line}
            face={lost ? 'worried' : face}
            select={(value) => {
              if (value !== bet) speak('chip');
              setPanel(null);
              setSelectionVersion(state?.version);
              setBet(value);
            }}
            deal={(value) => {
              if (state && active === null && coins >= value)
                act({ kind: 'deal', bet: value, version: state.version });
            }}
            move={(kind) => {
              if (state?.allowed.includes(kind))
                act({ kind, version: state.version });
            }}
          />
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
            <details
              onToggle={(event) => {
                const open = event.currentTarget.open;
                setPanel((current) =>
                  open ? 'rules' : current === 'rules' ? null : current,
                );
              }}
            >
              <summary>{t('rules')}</summary>
              <h3>{t('pays')}</h3>
              <p>{t('controls')}</p>
              <p>{t('rulesText')}</p>
              <p>{t('splitText')}</p>
              <p>{t('resume')}</p>
            </details>
            {stats && state && (
              <details
                onToggle={(event) => {
                  const open = event.currentTarget.open;
                  setPanel((current) =>
                    open ? 'records' : current === 'records' ? null : current,
                  );
                }}
              >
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
