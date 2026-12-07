import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  spyOn,
} from 'bun:test';
import { StrictMode } from 'react';
import { AchievementBanners } from './AchievementBanners';
import { useAchievementBanners } from './hooks/useAchievementBanners';
import { useAchievementBannersPaused } from './hooks/useAchievementBannersPaused';

let desktop = false;
let resize: (() => void) | undefined;
const restores: Array<() => void> = [];

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(0);
  desktop = false;
  const media = spyOn(window, 'matchMedia').mockImplementation((query) => ({
    get matches() {
      return query === '(min-width: 640px)' && desktop;
    },
    media: query,
    onchange: null,
    addEventListener: (_event: string, listener: unknown) => {
      if (typeof listener === 'function') resize = () => listener();
    },
    removeEventListener: () => {
      resize = undefined;
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => true,
  }));
  restores.push(() => media.mockRestore());
});
afterEach(() => {
  for (const restore of restores.splice(0)) restore();
  jest.useRealTimers();
});

function advance(ms: number) {
  act(() => jest.advanceTimersByTime(ms));
}
function Controls({
  paused = false,
  owner = true,
}: {
  paused?: boolean;
  owner?: boolean;
}) {
  const publish = useAchievementBanners();
  return (
    <>
      {owner && <Pause paused={paused} />}
      <button
        onClick={() =>
          publish(
            Array.from({ length: 4 }, (_, index) => ({
              title: 'Unlocked',
              name: `Badge ${index}`,
              reward: '25 XP',
              rarity: 'common',
              dismissLabel: `Dismiss ${index}`,
              icon: '★',
              action: { label: `View ${index}`, onClick: () => {} },
            })),
          )
        }
      >
        Publish
      </button>
    </>
  );
}
function Pause({ paused }: { paused: boolean }) {
  useAchievementBannersPaused(paused);
  return null;
}
function rows() {
  return [
    ...document.querySelectorAll<HTMLElement>('.achievement-banner-row'),
  ].filter((row) => row.dataset.parked !== 'true');
}

describe('AchievementBanners', () => {
  it('keeps mobile overflow queued and preserves remaining time through a long detail pause', () => {
    const tree = render(
      <AchievementBanners>
        <Controls />
      </AchievementBanners>,
    );
    fireEvent.click(screen.getByText('Publish'));
    expect(rows()).toHaveLength(2);
    expect(screen.queryByText('Badge 2')).toBeNull();
    advance(2000);
    tree.rerender(
      <AchievementBanners>
        <Controls paused />
      </AchievementBanners>,
    );
    advance(30000);
    expect(rows().every((row) => row.dataset.leaving === 'false')).toBe(true);
    tree.rerender(
      <AchievementBanners>
        <Controls />
      </AchievementBanners>,
    );
    advance(2499);
    expect(rows().every((row) => row.dataset.leaving === 'false')).toBe(true);
    advance(1);
    expect(
      screen
        .getByText('Badge 0')
        .closest('.achievement-banner-row')
        ?.getAttribute('data-leaving'),
    ).toBe('true');
    advance(1100);
    expect(screen.queryByText('Badge 0')).toBeNull();
    expect(screen.getByText('Badge 2')).toBeTruthy();
  });

  it('pauses on mouse, focus, and held touch, and admits no new banners while paused', () => {
    const tree = render(
      <AchievementBanners>
        <Controls paused />
      </AchievementBanners>,
    );
    fireEvent.click(screen.getByText('Publish'));
    expect(rows()).toHaveLength(0);
    tree.rerender(
      <AchievementBanners>
        <Controls />
      </AchievementBanners>,
    );
    const row = rows().find((item) => item.textContent?.includes('Badge 0'))!;
    fireEvent.mouseEnter(row);
    advance(10000);
    expect(row.dataset.leaving).toBe('false');
    fireEvent.mouseLeave(row);
    fireEvent.focus(screen.getByText('View 0'));
    advance(10000);
    expect(row.dataset.leaving).toBe('false');
    fireEvent.blur(screen.getByText('View 0'));
    fireEvent.pointerDown(row, { pointerType: 'touch' });
    advance(10000);
    expect(row.dataset.leaving).toBe('false');
    fireEvent.pointerUp(row, { pointerType: 'touch' });
    advance(4500);
    expect(row.dataset.leaving).toBe('true');
  });

  it('shows three on desktop, parks the third on resize, and resumes without losing its time', () => {
    desktop = true;
    render(
      <AchievementBanners>
        <Controls />
      </AchievementBanners>,
    );
    fireEvent.click(screen.getByText('Publish'));
    expect(rows()).toHaveLength(3);
    advance(2000);
    for (const row of rows().filter(
      (item) => !item.textContent?.includes('Badge 2'),
    ))
      fireEvent.mouseEnter(row);
    act(() => {
      desktop = false;
      resize?.();
    });
    expect(rows()).toHaveLength(2);
    advance(10000);
    expect(
      screen
        .getByText('Badge 2')
        .closest('.achievement-banner-row')
        ?.getAttribute('data-leaving'),
    ).toBe('false');
    act(() => {
      desktop = true;
      resize?.();
    });
    expect(rows().length).toBeLessThanOrEqual(3);
    advance(4779);
    expect(
      screen
        .getByText('Badge 2')
        .closest('.achievement-banner-row')
        ?.getAttribute('data-leaving'),
    ).toBe('false');
    advance(1);
    expect(
      screen
        .getByText('Badge 2')
        .closest('.achievement-banner-row')
        ?.getAttribute('data-leaving'),
    ).toBe('true');
  });

  it('balances StrictMode pause owners and releases a removed owner', () => {
    const tree = render(
      <StrictMode>
        <AchievementBanners>
          <Controls paused />
        </AchievementBanners>
      </StrictMode>,
    );
    fireEvent.click(screen.getByText('Publish'));
    expect(rows()).toHaveLength(0);
    tree.rerender(
      <StrictMode>
        <AchievementBanners>
          <Controls owner={false} />
        </AchievementBanners>
      </StrictMode>,
    );
    expect(rows()).toHaveLength(2);
    advance(4500);
    expect(rows().some((row) => row.dataset.leaving === 'true')).toBe(true);
    tree.unmount();
    render(
      <AchievementBanners>
        <Controls />
      </AchievementBanners>,
    );
    fireEvent.click(screen.getByText('Publish'));
    expect(rows()).toHaveLength(2);
  });
  it('keeps independent pause owners isolated until the last owner releases', () => {
    const tree = render(
      <AchievementBanners>
        <Controls paused />
        <Pause paused />
      </AchievementBanners>,
    );
    fireEvent.click(screen.getByText('Publish'));
    tree.rerender(
      <AchievementBanners>
        <Controls />
        <Pause paused />
      </AchievementBanners>,
    );
    advance(30000);
    expect(rows()).toHaveLength(0);
    tree.rerender(
      <AchievementBanners>
        <Controls />
      </AchievementBanners>,
    );
    expect(rows()).toHaveLength(2);
    advance(4500);
    expect(rows().some((row) => row.dataset.leaving === 'true')).toBe(true);
  });
});

it('freezes native exit effects and parks a responsive overflow card without cancelling its animation', () => {
  desktop = true;
  const tree = render(
    <AchievementBanners>
      <Controls />
    </AchievementBanners>,
  );
  fireEvent.click(screen.getByText('Publish'));
  const row = screen
    .getByText('Badge 2')
    .closest<HTMLElement>('.achievement-banner-row')!;
  let paused = false;
  Object.defineProperty(row, 'getAnimations', {
    value: () => [
      {
        playState: paused ? 'paused' : 'running',
        pause: () => {
          paused = true;
        },
        play: () => {
          paused = false;
        },
      },
    ],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss 2' }));
  advance(200);
  tree.rerender(
    <AchievementBanners>
      <Controls paused />
    </AchievementBanners>,
  );
  expect(paused).toBe(true);
  advance(30000);
  tree.rerender(
    <AchievementBanners>
      <Controls />
    </AchievementBanners>,
  );
  expect(paused).toBe(false);
  act(() => {
    desktop = false;
    resize?.();
  });
  expect(paused).toBe(true);
  expect(row.style.display).not.toBe('none');
  advance(30000);
  act(() => {
    desktop = true;
    resize?.();
  });
  expect(paused).toBe(false);
  advance(899);
  expect(row.isConnected).toBe(true);
  advance(1);
  expect(row.isConnected).toBe(false);
});
