import { describe, expect, it } from 'bun:test';
import { PongArenaEngine } from './PongArenaEngine';

describe('PongArenaEngine hardening', () => {
  it('stops advancing elapsedMs and phase after series-over or no-contest', () => {
    const engine = new PongArenaEngine({ ruleset: 'classic-1v1' });
    engine.forceWinner(0);
    const before = engine.getState().elapsedMs;
    engine.tick(100);
    expect(engine.getState().elapsedMs).toBe(before);
    expect(engine.getState().phase).toBe('series-over');

    const nc = new PongArenaEngine({ ruleset: 'classic-1v1' });
    nc.setNoContest();
    const ncBefore = nc.getState().elapsedMs;
    nc.tick(100);
    expect(nc.getState().elapsedMs).toBe(ncBefore);
    expect(nc.getState().phase).toBe('no-contest');
  });

  it('bounces off inactive walls and never awards points to empty seats in 2-player air-hockey', () => {
    const engine = new PongArenaEngine({
      ruleset: 'air-hockey',
      targetScore: 3,
    });
    engine.setSlotActive(2, false);
    engine.setSlotActive(3, false);

    // Put ball moving through inactive top wall (y < 0); should bounce cleanly and not score.
    const internals = engine as unknown as {
      state: ReturnType<PongArenaEngine['getState']>;
      concedeSide: (
        side: 'left' | 'right' | 'top' | 'bottom',
        ball: unknown,
      ) => void;
    };
    const ball = internals.state.balls[0]!;
    ball.vy = -200;
    ball.y = -2;
    internals.concedeSide('top', ball);
    expect(internals.state.score).toEqual([0, 0, 0, 0]);
    expect(ball.vy).toBeGreaterThan(0);

    // Conceding left wall in 2-player (slots 0 & 1 active) credits slot 1 even if lastTouchSlot was null.
    ball.lastTouchSlot = null;
    internals.concedeSide('left', ball);
    expect(internals.state.score[1]).toBe(1);
    expect(internals.state.score[2]).toBe(0);
    expect(internals.state.score[3]).toBe(0);

    // Conceding right wall credits slot 0 (not unoccupied slot 2).
    internals.concedeSide('right', ball);
    expect(internals.state.score[0]).toBe(1);
    expect(internals.state.score[2]).toBe(0);
  });

  it('detaches expired sticky balls even without a release input', () => {
    const engine = new PongArenaEngine({ ruleset: 'powerup-battle' });
    const internals = engine as unknown as {
      state: ReturnType<PongArenaEngine['getState']>;
    };
    const paddle = internals.state.paddles[0]!;
    paddle.stickyUntilMs = 500;
    const ball = internals.state.balls[0]!;
    ball.stickyPaddleId = paddle.id;
    ball.vx = 0;
    ball.vy = 0;

    engine.tick(600);
    const after = engine.getState();
    expect(after.balls[0]!.stickyPaddleId).toBeNull();
    expect(Math.hypot(after.balls[0]!.vx, after.balls[0]!.vy)).toBeGreaterThan(
      0,
    );
  });

  it('clears shields, power-ups, and extra-paddle clones between bestOf games', () => {
    const engine = new PongArenaEngine({
      ruleset: 'powerup-battle',
      bestOf: 3,
      targetScore: 1,
    });
    const internals = engine as unknown as {
      state: ReturnType<PongArenaEngine['getState']>;
      applyPowerUp: (kind: 'shield' | 'extra-paddle', paddle: unknown) => void;
      scoreTeam: (team: number) => void;
    };
    internals.applyPowerUp('shield', internals.state.paddles[0]!);
    internals.applyPowerUp('extra-paddle', internals.state.paddles[0]!);
    expect(internals.state.paddles.some((p) => p.id >= 1000)).toBe(true);
    expect(internals.state.paddles[0]!.shield).toBe(1);

    internals.scoreTeam(0);
    expect(engine.getState().phase).toBe('game-over');

    engine.tick(1300);
    const nextGame = engine.getState();
    expect(nextGame.phase).toBe('serving');
    expect(nextGame.powerUps).toEqual([]);
    expect(nextGame.paddles.some((p) => p.id >= 1000)).toBe(false);
    expect(nextGame.paddles[0]!.shield).toBe(0);
  });

  it('wraps radial paddle motion across +-pi and skips double reflection when moving inward', () => {
    const engine = new PongArenaEngine({ ruleset: 'radial-duel' });
    const internals = engine as unknown as {
      state: ReturnType<PongArenaEngine['getState']>;
      handleRadialPaddles: (ball: unknown) => void;
    };
    const p0 = internals.state.paddles[0]!;
    p0.angle = Math.PI - 0.05;
    p0.axisPosition = p0.angle;
    // Target near -Math.PI + 0.05 wraps via +pi/-pi instead of going the long way around 0.
    engine.setInput(0, { axis: 0, target: 0.05 / Math.PI / 2, release: false });
    engine.tick(16);
    const updatedAngle = engine.getState().paddles[0]!.angle;
    expect(updatedAngle).toBeGreaterThanOrEqual(-Math.PI);
    expect(updatedAngle).toBeLessThanOrEqual(Math.PI);
    expect(Math.abs(updatedAngle)).toBeGreaterThan(Math.PI - 0.2);

    // Ball outside radius already moving inward (dot <= 0) must not be reflected back outward.
    const ball = internals.state.balls[0]!;
    ball.x = engine.getConfig().width / 2 + 225;
    ball.y = engine.getConfig().height / 2;
    ball.vx = -200;
    ball.vy = 0;
    internals.state.paddles[0]!.angle = 0;
    internals.handleRadialPaddles(ball);
    expect(ball.vx).toBe(-200);
  });
});
