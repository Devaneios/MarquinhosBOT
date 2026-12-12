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
  function status() {
    if (lost) return 'Conexão encerrada. Volte ao menu para entrar de novo.';
    if (warning) return warning;
    if (!state) return 'Conectando…';
    if (pending === 'spin') return 'Aguardando resultado…';
    if (rolling) return 'Girando…';
    if (state.finished) return `Fim de jogo · ${state.total} pontos`;
    if (!last) return 'Escolha o multiplicador e gire';
    if (!last.multiplier) return 'Sem prêmio neste giro';
    const match = last.multiplier === 2 ? 'Par' : 'Trio';
    return `+${last.bet * last.multiplier} pontos · ${match} · ${last.bet} × ${last.multiplier}`;
  }
  return (
    <div className="slots-page">
      <GameHeader titleKey="slots.name" titleNs="games" onBack={back} />
      <main>
        <section className="slots-machine slots-live" aria-label="Caça-níqueis">
          <div className="slots-score">
            <span>
              Giros feitos <b>{displayed?.spins ?? 0}</b>
            </span>
            <span>
              Pontos <b>{displayed?.total ?? 0}</b>
            </span>
          </div>
          <Reels
            key={rolling ? 'moving' : 'rest'}
            rest={reels}
            highlight={!rolling && !!last?.multiplier}
            spin={rolling ? animation.spin : undefined}
          />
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
                  aria-label="Diminuir multiplicador"
                  disabled={locked || bet <= betRange.min}
                  onClick={() => setBet(bet - betRange.step)}
                >
                  −
                </button>
                <span>
                  Multiplicador <b>{bet}</b>
                </span>
                <button
                  aria-label="Aumentar multiplicador"
                  disabled={locked || bet >= betRange.max}
                  onClick={() => setBet(bet + betRange.step)}
                >
                  +
                </button>
              </div>
              <button
                className="slots-main"
                disabled={locked}
                onClick={() =>
                  state && act({ kind: 'spin', bet, version: state.version })
                }
              >
                {rolling
                  ? 'Girando…'
                  : pending === 'spin'
                    ? 'Aguarde…'
                    : 'Girar'}
              </button>
              <button
                className="slots-stop"
                disabled={locked || !state?.spins}
                onClick={() =>
                  state && act({ kind: 'stop', version: state.version })
                }
              >
                Encerrar partida
              </button>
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
          <p>O multiplicador define os pontos. Os giros não gastam saldo.</p>
        </aside>
      </main>
    </div>
  );
}
