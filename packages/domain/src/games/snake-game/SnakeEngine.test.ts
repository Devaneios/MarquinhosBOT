import { describe, expect, it } from 'bun:test';
import { SnakeEngine } from './SnakeEngine';

describe('SnakeEngine hardening', () => {
  it('kills both snakes on a simultaneous head-on collision and ignores dead corpses', () => {
    const engine = new SnakeEngine({ width: 20, height: 15, foodSpawnRate: 0 });
    engine.addSnake('player2');
    const state = engine.getState();
    // Place player1 and player2 heads two steps apart moving toward each other along y=5.
    state.snakes['player1']!.segments = [
      { x: 5, y: 5 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
    ];
    state.snakes['player1']!.direction = 'right';
    state.snakes['player1']!.nextDirection = 'right';

    state.snakes['player2']!.segments = [
      { x: 7, y: 5 },
      { x: 8, y: 5 },
      { x: 9, y: 5 },
    ];
    state.snakes['player2']!.direction = 'left';
    state.snakes['player2']!.nextDirection = 'left';

    const internal = engine as unknown as { state: typeof state };
    internal.state = state;
    engine.tick();

    const after = engine.getState();
    expect(after.snakes['player1']!.alive).toBe(false);
    expect(after.snakes['player2']!.alive).toBe(false);
    expect(after.winner).toBeNull();
  });

  it('ignores dead snake segments on subsequent ticks', () => {
    const engine = new SnakeEngine({ width: 20, height: 15, foodSpawnRate: 0 });
    engine.addSnake('player2');
    engine.addSnake('p3');
    const internal = engine as unknown as {
      state: ReturnType<SnakeEngine['getState']>;
    };
    internal.state.snakes['player2']!.alive = false;
    internal.state.snakes['player2']!.segments = [{ x: 6, y: 5 }];
    internal.state.snakes['player1']!.segments = [{ x: 5, y: 5 }];
    internal.state.snakes['player1']!.direction = 'right';
    internal.state.snakes['player1']!.nextDirection = 'right';

    engine.tick();
    expect(engine.getState().snakes['player1']!.alive).toBe(true);
  });

  it('spawns 5+ snakes strictly inside the playable grid bounds', () => {
    const engine = new SnakeEngine({ width: 20, height: 12 });
    for (let i = 0; i < 6; i++) {
      engine.addSnake(`player-${i}`);
    }
    const state = engine.getState();
    for (const snake of Object.values(state.snakes)) {
      for (const seg of snake.segments) {
        expect(seg.y).toBeGreaterThanOrEqual(1);
        expect(seg.y).toBeLessThan(11);
      }
    }
  });
});
