import type { TowerState } from '@marquinhos/contracts/activity/games/towerUnstable';
import { act, render } from '@testing-library/react';
import { describe, expect, it, mock } from 'bun:test';

interface FakeGraphics {
  handlers: Record<string, () => void>;
  eventMode: string;
  cursor: string;
}

let createdGraphics: FakeGraphics[];
let tickerCallbacks: Array<() => void>;

function installPixiMock() {
  createdGraphics = [];
  tickerCallbacks = [];
  mock.module('pixi.js', () => {
    class Graphics implements FakeGraphics {
      handlers: Record<string, () => void> = {};
      eventMode = '';
      cursor = '';
      roundRect() {
        return this;
      }
      fill() {
        return this;
      }
      position = { set: () => {} };
      on(event: string, cb: () => void) {
        this.handlers[event] = cb;
      }
      destroy() {}
      constructor() {
        createdGraphics.push(this);
      }
    }
    class Application {
      private children: FakeGraphics[] = [];
      stage = {
        removeChildren: () => {
          const removed = this.children;
          this.children = [];
          return removed;
        },
        addChild: (child: FakeGraphics) => {
          this.children.push(child);
        },
        position: { set: () => {} },
      };
      ticker = {
        start() {},
        stop() {},
        add(fn: () => void) {
          tickerCallbacks.push(fn);
          fn();
        },
        remove(fn: () => void) {
          tickerCallbacks = tickerCallbacks.filter((cb) => cb !== fn);
        },
      };
      async init() {}
      destroy() {}
    }
    return { Application, Graphics };
  });
}

// Level index 0 is only "eligible" (per TowerCanvas's `i < totalLevels
// - 2` rule — the top two levels are never eligible, matching Jenga's real
// rule) when there are at least 3 levels total, so this fixture needs 3.
const stateOnMyTurn: TowerState = {
  status: 'playing',
  levels: [
    { present: [true, true, true] },
    { present: [true, true, true] },
    { present: [true, true, true] },
  ],
  currentPlayer: 'user-a',
  turnOrder: ['user-a', 'user-b'],
  eliminated: [],
  winner: null,
  lastPull: null,
  pendingBlocks: 0,
  totalRemoved: 0,
  totalBlocksOriginal: 9,
  eligibleLevelCount: 1,
};

async function renderCanvas(props: {
  role: 'player' | 'spectator' | 'queued' | null;
  onPull: (level: number, position: number) => void;
}) {
  installPixiMock();
  const { TowerCanvas } = await import(`./TowerCanvas.tsx?${Math.random()}`);
  await act(async () => {
    render(
      <TowerCanvas
        state={stateOnMyTurn}
        userId="user-a"
        role={props.role}
        onPull={props.onPull}
      />,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('TowerCanvas pull gating', () => {
  it('does not pull a block when the viewer is a spectator, even on their nominal turn', async () => {
    const onPull = mock((_l: number, _p: number) => {});
    await renderCanvas({ role: 'spectator', onPull });

    const eligible = createdGraphics.find((g) => g.handlers.pointerdown);
    expect(eligible).toBeUndefined(); // spectator: no eligible block gets a handler at all
    expect(onPull).not.toHaveBeenCalled();
  });

  it('does not pull a block when the viewer is queued', async () => {
    const onPull = mock((_l: number, _p: number) => {});
    await renderCanvas({ role: 'queued', onPull });

    const eligible = createdGraphics.find((g) => g.handlers.pointerdown);
    expect(eligible).toBeUndefined();
    expect(onPull).not.toHaveBeenCalled();
  });

  it('pulls a block for a seated player on their turn', async () => {
    const onPull = mock((_l: number, _p: number) => {});
    await renderCanvas({ role: 'player', onPull });

    const eligible = createdGraphics.find((g) => g.handlers.pointerdown);
    expect(eligible).toBeTruthy();
    eligible?.handlers.pointerdown?.();

    expect(onPull).toHaveBeenCalled();
  });

  it('does not reallocate Graphics objects across ticker frames when state is unchanged', async () => {
    const onPull = mock((_l: number, _p: number) => {});
    await renderCanvas({ role: 'player', onPull });
    const initialCount = createdGraphics.length;
    expect(initialCount).toBe(9);

    for (let i = 0; i < 100; i++) {
      for (const cb of tickerCallbacks) cb();
    }

    expect(createdGraphics.length).toBe(initialCount);
  });
});
