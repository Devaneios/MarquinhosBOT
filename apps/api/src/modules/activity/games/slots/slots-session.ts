import {
  symbols,
  type SlotsAction,
  type SlotsState,
} from '@marquinhos/contracts/activity/games/slots';
import { calculatePayout } from '@marquinhos/domain/games/casino/slots';
import { randomInt } from 'node:crypto';

// Match the former command's per-player cooldown across rooms on this server.
const nextGame = new Map<string, number>();
const cooldownMs = 15_000;

const initial: SlotsState = {
  coins: 0,
  version: 0,
  spins: 0,
  total: 0,
  finished: false,
  last: null,
};

/** One private match. Only the first spin starts a recordable game. */
export class SlotsSession {
  private player?: string;
  private current = initial;
  private started = 0;
  private nextSpin = 0;
  private queue = Promise.resolve();
  /** Keep join, sync, actions and disposal ordered across database awaits. */
  enqueue(task: () => Promise<void> | void) {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }
  constructor(
    private readonly balance: (userId: string) => Promise<number>,
    private readonly settle: (
      userId: string,
      stake: number,
      prize: number,
    ) => Promise<number | null>,
    private readonly record: (userId: string, durationMs: number) => void,
  ) {}
  /** Refreshes the authenticated player’s guild balance on join and sync. */
  async refresh(userId: string) {
    const coins = await this.balance(userId);
    this.current = { ...this.current, coins };
  }
  get state() {
    return this.current;
  }
  /** Applies a validated action once, ignoring stale versions. Settles the wager before publishing a spin. Returns a rejection for cooldown or insufficient coins. */
  async act(userId: string, action: SlotsAction) {
    const s = this.current;
    if (action.version !== s.version) return;
    if (action.kind === 'stop') return this.finish();
    if (action.kind === 'restart') {
      if (s.finished)
        this.current = { ...initial, coins: s.coins, version: s.version + 1 };
      return;
    }
    const now = Date.now();
    if (s.finished) return;
    if (!s.spins) {
      const remaining = (nextGame.get(userId) ?? 0) - now;
      if (remaining > 0)
        return `Aguarde ${Math.ceil(remaining / 1000)} s para iniciar outra partida.`;
    } else if (now < this.nextSpin) return;
    const draw = () => symbols[randomInt(symbols.length)]!;
    const reels: NonNullable<SlotsState['last']>['reels'] = [
      draw(),
      draw(),
      draw(),
    ];
    const { multiplier } = calculatePayout(reels);
    // Reserve before awaiting the database so another room cannot race this start.
    const deadline = now + cooldownMs;
    if (!s.spins) nextGame.set(userId, deadline);
    let coins: number | null = null;
    try {
      coins = await this.settle(userId, action.bet, action.bet * multiplier);
    } finally {
      if (coins === null && !s.spins && nextGame.get(userId) === deadline)
        nextGame.delete(userId);
    }
    if (coins === null) {
      await this.refresh(userId);
      return 'Saldo insuficiente.';
    }
    if (!s.spins) {
      setTimeout(() => {
        if (nextGame.get(userId) === deadline) nextGame.delete(userId);
      }, cooldownMs).unref();
      this.started = now;
      this.player = userId;
    }
    this.nextSpin = now + 750;
    this.current = {
      coins,
      version: s.version + 1,
      spins: s.spins + 1,
      total: s.total + action.bet * multiplier,
      finished: false,
      last: { reels, bet: action.bet, multiplier },
    };
  }
  /** Stop and room disposal may both run. Record at most once. */
  finish() {
    if (!this.player || this.current.finished || !this.current.spins) return;
    this.current = {
      ...this.current,
      finished: true,
      version: this.current.version + 1,
    };
    this.record(this.player, Date.now() - this.started);
  }
}
