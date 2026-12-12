import type { GameProps } from '@/games/GameModule';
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
  type SlotsState,
} from '@marquinhos/contracts/activity/games/slots';
import { parseMessage } from '@marquinhos/contracts/activity/protocol';
import { calculatePayout } from '@marquinhos/domain/games/casino/slots';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Reels, type Spin } from './Reels';
import { PrizeIcons } from './Symbols';
import { trajectory, type Icon } from './motion';
import './slots.css';

const initial: Icon[] = ['🍒', '💎', '🔔'];
const end = trajectory(2).end;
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
  const [warning, setWarning] = useState('');
  const { send, connectionState } = useColyseusRoom(
    'slots',
    session,
    colyseusUrl(),
    (raw) => {
      const msg = parseMessage(serverMessageSchema, raw);
      if (!msg) return;

      if (msg.type === 'action_rejected') {
        setPending(undefined);
        setWarning(msg.payload.error);
        return;
      }
      const next = msg.payload;
      if (state && next.version < state.version) return;
      setPending(undefined);
      if (
        state &&
        pending === 'spin' &&
        next.spins === state.spins + 1 &&
        next.last &&
        !next.finished &&
        !document.hidden &&
        !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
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
      if (next.spins === 0) setBet(betRange.initial);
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
  }, [animation, rolling]);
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
    setPending(action.kind);
    send({ type: 'slots_action', payload: action });
  }
  const last = displayed?.last;
  const reels = last?.reels ?? initial;
  const insufficient = !!state && bet > state.coins;
  function status() {
    if (lost) return 'Conexão encerrada. Volte ao menu para entrar de novo.';
    if (warning) return warning;
    if (!state) return 'Conectando…';
    if (pending === 'spin') return 'Aguardando resultado…';
    if (rolling) return 'Girando…';
    if (state.finished) return `Fim de jogo · ${state.total} moedas em prêmios`;
    if (state.coins < betRange.min)
      return `Saldo abaixo de ${betRange.min} moedas`;
    if (insufficient) return 'Diminua a aposta para girar';
    if (!last) return 'Puxe a alavanca para girar';
    if (!last.multiplier) return 'Sem prêmio neste giro';
    const match = last.multiplier === 2 ? 'Par' : 'Trio';
    return `Prêmio: ${last.bet * last.multiplier} moedas · ${match} · ${last.bet} × ${last.multiplier}`;
  }
  return (
    <div className="slots-page">
      <GameHeader titleKey="slots.name" titleNs="games" onBack={back} />
      <main>
        <section className="slots-machine slots-live" aria-label="Caça-níqueis">
          <div className="slots-score">
            <span>
              Giros <b>{displayed?.spins ?? 0}</b>
            </span>
            <span>
              Moedas <b>{displayed?.coins ?? '—'}</b>
            </span>
          </div>
          <div className="slots-window">
            <Reels
              key={rolling ? 'moving' : 'rest'}
              rest={reels}
              highlight={!rolling && !!last?.multiplier}
              spin={rolling ? animation.spin : undefined}
            />
            {!state?.finished && (
              <Lever
                disabled={locked || insufficient}
                onSpin={() =>
                  state && act({ kind: 'spin', bet, version: state.version })
                }
              />
            )}
          </div>
          <p role="status">{status()}</p>
          {state?.finished ? (
            <button
              className="slots-main"
              disabled={locked}
              onClick={() => act({ kind: 'restart', version: state.version })}
            >
              Jogar de novo
            </button>
          ) : (
            <>
              <div className="slots-bet">
                <button
                  aria-label="Diminuir aposta"
                  disabled={locked || bet <= betRange.min}
                  onClick={() => {
                    setWarning('');
                    setBet(bet - betRange.step);
                  }}
                >
                  −
                </button>
                <span>
                  Aposta <b>{bet}</b>
                </span>
                <button
                  aria-label="Aumentar aposta"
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
            </>
          )}
        </section>
        <button
          className="slots-toggle"
          aria-expanded={showPrizes}
          aria-controls="slot-prizes"
          onClick={() => togglePrizes(!showPrizes)}
        >
          {showPrizes ? 'Ocultar prêmios' : 'Ver prêmios'}
        </button>
        <aside id="slot-prizes" data-open={showPrizes}>
          <h2>Prêmios</h2>
          {[...symbols].reverse().map((icon) => {
            const trio = [icon, icon, icon];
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
                <b>{calculatePayout(trio).multiplier}×</b>
              </div>
            );
          })}
          <div data-win={!rolling && last?.multiplier === 2}>
            Dois iguais{' '}
            <b>
              {calculatePayout([symbols[0], symbols[0], symbols[1]]).multiplier}
              ×
            </b>
          </div>
          <p>
            Cada giro custa a aposta em moedas. O prêmio é a aposta multiplicada
            pelo valor da tabela.
          </p>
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
  const [start, setStart] = useState<number>();
  const [pull, setPull] = useState(0);
  const [animate, setAnimate] = useState(false);
  return (
    <button
      className="slots-lever"
      aria-label="Girar"
      title="Puxar alavanca"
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
