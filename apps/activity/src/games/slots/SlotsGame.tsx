import type { GameProps } from '@/games/GameModule';
import {
  useGameStatus,
  type Status,
} from '@/games/shared/presence/useGameStatus';
import {
  fetchWsSessionToken,
  type WsSession,
} from '@/games/shared/session/gameSession';
import {
  ConnectingScreen,
  ErrorScreen,
  GameHeader,
} from '@/games/shared/shell';
import { colyseusUrl } from '@/platform/api/apiBase';
import { errorMessage, isAuthError } from '@/platform/api/http';
import { useColyseusRoom } from '@/platform/realtime/colyseus/useColyseusRoom';
import { useNavigateHome } from '@/shared/motion/transitions';
import {
  betRange,
  serverMessageSchema,
  symbols,
  type SlotsAction,
  type SlotsRecords,
  type SlotsState,
} from '@marquinhos/contracts/activity/games/slots';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { calculatePayout } from '@marquinhos/domain/games/casino/slots';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CoinBalance } from './CoinBalance';
import { defaults, fastMotion, trajectory, type Icon } from './motion';
import { Records } from './Records';
import { Reels, type Spin } from './Reels';
import './slots.css';
import { PrizeIcons, ReelIcons } from './Symbols';
import { useSlotsPreference } from './useSlotsPreference';
import { useSlotsSound } from './useSlotsSound';

const signed = (value: number) => (value > 0 ? '+' + value : String(value));

const initial: Icon[] = ['🍒', '💎', '🔔'];

const Lab = import.meta.env.DEV
  ? lazy(() => import('./Playground').then((m) => ({ default: m.Playground })))
  : null;
export function SlotsGame(props: GameProps) {
  if (Lab && new URLSearchParams(window.location.search).has('reels'))
    return (
      <Suspense>
        <Lab />
      </Suspense>
    );
  return <LiveGame {...props} />;
}

function LiveGame({ identity, onAuthInvalid }: GameProps) {
  const home = useNavigateHome();
  const [session, setSession] = useState<WsSession>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetchWsSessionToken({ game: 'slots', mode: 'single', identity })
      .then((value) => {
        if (active) setSession(value);
      })
      .catch((reason) => {
        if (!active) return;
        if (isAuthError(reason)) onAuthInvalid();
        else setError(errorMessage(reason));
      });
    return () => {
      active = false;
    };
  }, [identity, onAuthInvalid]);
  if (error)
    return (
      <ErrorScreen
        message={error}
        onRetryAuth={onAuthInvalid}
        onBack={() => home()}
      />
    );
  if (!session)
    return (
      <ConnectingScreen subtitleKey="connectingSubtitle" subtitleNs="common" />
    );
  return <Machine key={session.token} session={session} back={() => home()} />;
}

function Machine({ session, back }: { session: WsSession; back: () => void }) {
  const { t } = useTranslation('games', { keyPrefix: 'slots' });
  const [warning, setWarning] = useState('');
  const sound = useSlotsSound();
  const [fast, setFast] = useSlotsPreference('fast');
  const [haptics, setHaptics] = useSlotsPreference('haptics');
  const config = fast ? fastMotion : defaults;
  const end = trajectory(2, config).end;
  const [panel, setPanel] = useState<'prizes' | 'records' | null>(null);
  const [openRecords, setOpenRecords] = useState(false);
  const [records, setRecords] = useState<SlotsRecords>();
  const [retry, setRetry] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    const update = () => {
      const left = Math.max(0, deadline - Date.now());
      setSeconds(Math.ceil(left / 1000));
      if (!left) {
        setDeadline(0);
        setWarning('');
      }
    };
    const timer = setInterval(update, 100);
    return () => clearInterval(timer);
  }, [deadline]);
  const [state, setState] = useState<SlotsState>();
  const [bet, setBet] = useState<number>(betRange.initial);
  const [pending, setPending] = useState<SlotsAction['kind']>();
  const [showPrizes, togglePrizes] = useState(false);
  const [animation, setAnimation] = useState<{
    spin: Spin;
    before: SlotsState;
    phase: 'spinning' | 'revealing';
  }>();
  const rolling = animation?.phase === 'spinning';
  const displayed = rolling ? animation.before : state;
  const { send, connectionState } = useColyseusRoom(
    'slots',
    session,
    colyseusUrl(),
    (raw) => {
      const msg = parseMessage(serverMessageSchema, raw);
      if (!msg) return;

      if (msg.type === 'slots_records') {
        setRecords(msg.payload);
        return;
      }
      if (msg.type === 'action_rejected') {
        setPending(undefined);
        setWarning(msg.payload.error);
        return;
      }
      const next = msg.payload;
      if (state && next.version < state.version) return;
      setPending(undefined);
      setDeadline(next.waitMs ? Date.now() + next.waitMs : 0);
      setSeconds(Math.ceil(next.waitMs / 1000));
      if (
        state &&
        pending === 'spin' &&
        next.spins === state.spins + 1 &&
        next.last &&
        !next.finished &&
        !document.hidden
      ) {
        const moving = !window.matchMedia?.('(prefers-reduced-motion: reduce)')
          .matches;
        sound.result(next.last.multiplier, moving, config);
        if (moving)
          setAnimation({
            before: state,
            phase: 'spinning',
            spin: {
              from: state.last?.reels ?? initial,
              to: next.last.reels,
              started: performance.now(),
            },
          });
      } else if (next.version !== state?.version) setAnimation(undefined);
      if (!next.spins && state?.finished) setBet(betRange.initial);
      setState(next);
      setWarning('');
    },
  );
  useEffect(() => {
    if (!animation) return;
    const elapsed = performance.now() - animation.spin.started;
    const timer = setTimeout(
      () =>
        setAnimation(
          rolling ? { ...animation, phase: 'revealing' } : undefined,
        ),
      (rolling ? end + 50 : end + 500) - elapsed,
    );
    const skip = () => {
      if (document.hidden) setAnimation(undefined);
    };
    document.addEventListener('visibilitychange', skip);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', skip);
    };
  }, [animation, rolling, end]);
  useEffect(() => {
    if (!openRecords || connectionState !== 'connected' || rolling || pending)
      return;
    send({ type: 'slots_records_request' });
    const timer = setTimeout(() => setRetry(true), 4500);
    return () => clearTimeout(timer);
  }, [
    openRecords,
    connectionState,
    rolling,
    pending,
    displayed?.version,
    send,
  ]);
  useEffect(() => {
    if (state && !pending) return;
    const timer = setInterval(() => send({ type: 'slots_sync' }), 3500);
    return () => clearInterval(timer);
  }, [state, pending, send]);
  const lost =
    connectionState === 'disconnected' || connectionState === 'error';
  const locked =
    !state ||
    pending !== undefined ||
    animation !== undefined ||
    connectionState !== 'connected';
  function act(action: SlotsAction) {
    if (locked) return;
    setPanel(null);
    setPending(action.kind);
    send({ type: 'slots_action', payload: action });
  }
  const pairMultiplier = calculatePayout([
    symbols[0],
    symbols[0],
    symbols[1],
  ]).multiplier;
  const last = displayed?.last;
  const reels = last?.reels ?? initial;
  const insufficient = !!state && bet > state.coins;
  const blocked = locked || insufficient || !!deadline || !!state?.finished;
  function spin() {
    if (!state || blocked) return;
    act({ kind: 'spin', bet, version: state.version });
    sound.pull();
    if (haptics && navigator.vibrate) navigator.vibrate(18);
  }
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        event.code !== 'Space' ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          'button,input,textarea,select,a,summary,[contenteditable],[role="button"]',
        )
      )
        return;
      event.preventDefault();
      if (!event.repeat) spin();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const net = displayed ? signed(displayed.total - displayed.wagered) : '—';
  const tier =
    rolling || !last
      ? undefined
      : last.multiplier === 60
        ? 'jackpot'
        : last.multiplier > 2
          ? 'triple'
          : last.multiplier
            ? 'pair'
            : 'loss';
  function presence(): Status {
    if (!displayed) return 'connecting';
    if (rolling || pending === 'spin') return 'spin';
    if (panel) return panel;
    if (displayed.finished) return ['spinEnd', displayed.spins];
    if (!last) return 'spinner';
    if (tier && tier !== 'loss') return [tier, last.multiplier];
    return ['spinAgain', displayed.spins];
  }
  useGameStatus(presence(), connectionState);
  function status() {
    if (lost) return t('lost');
    if (!state) return t('connecting');
    if (pending === 'spin') return t('pending');
    if (rolling) return t('rolling');
    if (state.finished)
      return (
        <>
          {t('finish', { total: state.total })}
          <small>{t('summary', { amount: state.wagered, net })}</small>
          <small>
            {t('stats', {
              best: state.best,
              rate: Math.round((state.wins * 100) / Math.max(1, state.spins)),
            })}
          </small>
        </>
      );
    if (!last) return t('start');
    const amount = last.bet * last.multiplier;
    return (
      <>
        <strong>
          {tier === 'jackpot' && t('jackpot')} {signed(amount - last.bet)}
        </strong>
        <small>
          {amount
            ? t('prize', { amount, bet: last.bet, multiplier: last.multiplier })
            : t('loss')}
        </small>
      </>
    );
  }
  const notice =
    state &&
    !lost &&
    !rolling &&
    !state.finished &&
    (seconds
      ? t('wait', { seconds })
      : warning ||
        (state.coins < betRange.min
          ? t('low', { min: betRange.min })
          : insufficient
            ? t('lower')
            : ''));
  return (
    <div className="slots-page">
      <GameHeader titleKey="slots.name" titleNs="games" onBack={back} />
      <main>
        <section
          className="slots-machine slots-live"
          aria-label={t('name')}
          data-tier={tier}
          data-rolling={rolling}
        >
          <div className="slots-score">
            <span>
              {t('spins')} <b>{displayed?.spins ?? 0}</b>
            </span>
            <span>
              {t('coins')}{' '}
              {displayed ? <CoinBalance coins={displayed.coins} /> : <b>—</b>}
            </span>
            <span>
              {t('net')} <b>{net}</b>
            </span>
          </div>
          <div className="slots-window">
            {animation?.phase === 'revealing' &&
              (tier === 'triple' || tier === 'jackpot') && (
                <div className="slots-shower" aria-hidden="true">
                  {Array.from(
                    { length: tier === 'jackpot' ? 22 : 9 },
                    (_, i) => (
                      <i
                        key={i}
                        style={{
                          left: ((i * 37) % 94) + '%',
                          animationDelay: (i % 5) * 22 + 'ms',
                        }}
                      />
                    ),
                  )}
                </div>
              )}
            <Reels
              key={rolling ? 'moving' : 'rest'}
              config={config}
              rest={reels}
              highlight={!rolling && !!last?.multiplier}
              spin={rolling ? animation.spin : undefined}
            />
            {!state?.finished && <Lever disabled={blocked} onSpin={spin} />}
          </div>
          <p role="status">
            {status()}
            {notice && <small>{notice}</small>}
          </p>
          {state?.finished ? (
            <button
              className="slots-main"
              disabled={locked}
              onClick={() => act({ kind: 'restart', version: state.version })}
            >
              {t('restart')}
            </button>
          ) : (
            <>
              <div className="slots-bet">
                <button
                  aria-label={t('minus')}
                  disabled={locked || bet <= betRange.min}
                  onClick={() => {
                    setWarning('');
                    setBet(bet - betRange.step);
                  }}
                >
                  −
                </button>
                <span>
                  {t('bet')} <b>{bet}</b>
                </span>
                <button
                  aria-label={t('plus')}
                  disabled={
                    locked ||
                    bet >= betRange.max ||
                    bet + betRange.step > (state?.coins ?? 0)
                  }
                  onClick={() => setBet(bet + betRange.step)}
                >
                  +
                </button>
              </div>
              <div className="slots-presets">
                {[5, 10, 25, 50, 100].map((value) => (
                  <button
                    key={value}
                    disabled={locked || value > (state?.coins ?? 0)}
                    aria-pressed={value === bet}
                    onClick={() => {
                      setWarning('');
                      setBet(value);
                    }}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="slots-tools">
            <button
              disabled={locked}
              aria-pressed={fast}
              onClick={() => setFast(!fast)}
            >
              {t('fast')}
            </button>
            {typeof navigator.vibrate === 'function' && (
              <button
                aria-pressed={haptics}
                onClick={() => setHaptics(!haptics)}
              >
                {t('haptics')}
              </button>
            )}
            <button
              aria-label={t('sound')}
              aria-pressed={sound.enabled}
              onClick={sound.toggle}
            >
              {sound.enabled ? t('soundOn') : t('soundOff')}
            </button>
          </div>
          {!!state?.spins && !state.finished && (
            <div className="slots-tools">
              <button
                disabled={locked}
                onClick={() => act({ kind: 'stop', version: state.version })}
              >
                {t('stop')}
              </button>
            </div>
          )}
          <details
            className="slots-history"
            onToggle={(event) => {
              const open = event.currentTarget.open;
              setPanel((current) =>
                open ? 'records' : current === 'records' ? null : current,
              );
              setOpenRecords(open);
              setRecords(undefined);
              setRetry(false);
            }}
          >
            <summary>{t('records')}</summary>
            {records ? (
              <Records records={records} />
            ) : retry ? (
              <button onClick={() => send({ type: 'slots_records_request' })}>
                {t('retry')}
              </button>
            ) : (
              t('loading')
            )}
          </details>
          {!!displayed?.history.length && (
            <details className="slots-history">
              <summary>{t('history')}</summary>
              {displayed.history.map((entry, i) => (
                <div key={displayed.spins - i}>
                  <ReelIcons icons={entry.reels} />
                  <span>
                    {entry.bet} × {entry.multiplier}
                  </span>
                  <b>{signed(entry.bet * (entry.multiplier - 1))}</b>
                </div>
              ))}
            </details>
          )}
        </section>
        <button
          className="slots-toggle"
          aria-expanded={showPrizes}
          aria-controls="slot-prizes"
          onClick={() => {
            setPanel((current) =>
              !showPrizes ? 'prizes' : current === 'prizes' ? null : current,
            );
            togglePrizes(!showPrizes);
          }}
        >
          {showPrizes ? t('hide') : t('show')}
        </button>
        <aside id="slot-prizes" data-open={showPrizes}>
          <h2>{t('prizes')}</h2>
          {[...symbols].reverse().map((icon) => {
            const multiplier = calculatePayout([icon, icon, icon]).multiplier;
            return (
              <div
                key={icon}
                data-win={
                  !rolling &&
                  last &&
                  last.multiplier > 2 &&
                  last.reels[0] === icon
                }
              >
                <PrizeIcons icon={icon} />
                <span>{multiplier}×</span>
                <b>{multiplier * bet}</b>
              </div>
            );
          })}
          <div data-win={!rolling && last?.multiplier === 2}>
            <span>{t('pair')}</span>
            <span>{pairMultiplier}×</span>
            <b>{bet * pairMultiplier}</b>
          </div>
          <p>{t('rules', { bet })}</p>
        </aside>
      </main>
    </div>
  );
}

function Lever({
  disabled,
  onSpin,
}: {
  disabled: boolean;
  onSpin: () => void;
}) {
  const { t } = useTranslation('games', { keyPrefix: 'slots' });
  const [start, setStart] = useState<number>();
  const [pull, setPull] = useState(0);
  const [animate, setAnimate] = useState(false);
  return (
    <button
      className="slots-lever"
      aria-label={t('spin')}
      title={t('pull')}
      disabled={disabled}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setStart(event.clientY);
      }}
      onPointerMove={(event) => {
        if (start === undefined || !event.isPrimary) return;
        const travel = event.currentTarget.clientHeight * 0.66;
        setPull(Math.min(1, Math.max(0, (event.clientY - start) / travel)));
      }}
      data-animate={animate}
      onAnimationEnd={() => setAnimate(false)}
      onPointerUp={() => setAnimate(pull < 0.5)}
      onLostPointerCapture={() => {
        setStart(undefined);
        setPull(0);
      }}
      onClick={(event) => {
        if (event.detail === 0) setAnimate(true);
        onSpin();
      }}
    >
      <svg viewBox="0 0 32 96" aria-hidden="true" shapeRendering="crispEdges">
        <path fill="#1e102b" d="M0 32h10v4h10v4h4v18h-4v4H10v4H0z" />
        <path fill="#ba572e" d="M0 34h8v30H0zM10 38h8v4h4v14h-4v4h-8z" />
        <path fill="#ffbf43" d="M0 36h8v20H0zM10 40h6v4h4v8H10z" />
        <path fill="#fff4ad" d="M0 38h8v5H0zM10 44h10v3H10z" />
        <g transform="translate(17 49)">
          <g
            className="slots-arm"
            style={pull ? { transform: `scaleY(${1 - 2 * pull})` } : undefined}
          >
            <path fill="#21122c" d="M-5 -32h10V2H-5z" />
            <path fill="#807294" d="M-3 -32h6V0h-6z" />
            <path fill="#fff7da" d="M-2 -32h3V0h-3z" />
          </g>
          <g
            className="slots-knob"
            style={
              pull ? { transform: `translateY(${64 * pull}px)` } : undefined
            }
          >
            <path
              fill="#21122c"
              d="M-7 -46H7v3h4v4h3v14h-3v4H7v3H-7v-3h-4v-4h-3v-14h3v-4h4z"
            />
            <path
              fill="#a30e41"
              d="M-6 -44H6v3h3v3h3v12H9v3H6v3H-6v-3h-3v-3h-3v-12h3v-3h3z"
            />
            <path
              fill="#ff3347"
              d="M-6 -44H6v3h3v11H6v4H-6v-2h-4v-10h2v-3h2z"
            />
            <path fill="#fff1cb" d="M-6 -40h6v3h-4v4h-3v-5h1z" />
          </g>
        </g>
      </svg>
    </button>
  );
}
