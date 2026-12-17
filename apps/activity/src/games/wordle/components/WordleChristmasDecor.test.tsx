import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'bun:test';
import {
  WordleChristmasDecor,
  WordleChristmasPocket,
} from './WordleChristmasDecor';

afterEach(cleanup);

describe('Christmas window snow', () => {
  it('clips desktop and pocket snow to separate decorative window paths', () => {
    const { container } = render(
      <>
        <WordleChristmasDecor />
        <WordleChristmasPocket />
      </>,
    );
    const windows = container.querySelectorAll('.wordle-window-snow');
    expect(windows).toHaveLength(2);
    const ids = Array.from(windows, (window, index) => {
      const id = window.querySelector('clipPath')?.id;
      expect(id).toBeTruthy();
      expect(window.querySelector('g')?.getAttribute('clip-path')).toBe(
        `url(#${id})`,
      );
      expect(window.querySelectorAll('.wordle-window-flake')).toHaveLength(
        index === 0 ? 22 : 24,
      );
      for (const depth of [0, 1, 2]) {
        expect(
          window.querySelectorAll(`[data-snow-depth="${depth}"]`),
        ).toHaveLength(index === 0 ? 2 : 4);
      }
      const distances = [0, 1, 2].map((depth) => {
        const layer = window.querySelector<SVGGElement>(
          `[data-snow-depth="${depth}"]`,
        );
        expect(layer?.classList.contains('wordle-snow-gust')).toBe(true);
        return parseFloat(
          layer!.style.getPropertyValue('--snow-gust-distance'),
        );
      });
      expect(distances[0]).toBeLessThan(distances[1]);
      expect(distances[1]).toBeLessThan(distances[2]);
      expect(window.getAttribute('aria-hidden')).toBe('true');
      return id;
    });
    expect(new Set(ids).size).toBe(2);
  });
});

it('adds decorative steam to both mug layouts and replaces the painted desktop steam', () => {
  const { container } = render(
    <>
      <WordleChristmasDecor />
      <WordleChristmasPocket />
    </>,
  );
  const steam = container.querySelectorAll('.wordle-mug-steam');
  expect(steam).toHaveLength(2);
  for (const overlay of steam) {
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
    expect(overlay.querySelectorAll('.wordle-mug-steam-wisp')).toHaveLength(3);
  }
  const clip = steam[0].querySelector('clipPath')?.id;
  expect(clip).toBeTruthy();
  expect(
    container
      .querySelector('.wordle-christmas-desk img')
      ?.getAttribute('style'),
  ).toContain(clip!);
});

it('places colored light strands on both tree illustrations', () => {
  const { container } = render(
    <>
      <WordleChristmasDecor />
      <WordleChristmasPocket />
    </>,
  );
  const trees = container.querySelectorAll('.wordle-tree-lights');
  expect(trees).toHaveLength(2);
  expect(trees[0].querySelectorAll('.wordle-tree-bulb-lit')).toHaveLength(21);
  expect(trees[1].querySelectorAll('.wordle-tree-bulb-lit')).toHaveLength(12);
  for (const tree of trees) {
    expect(tree.getAttribute('aria-hidden')).toBe('true');
    expect(
      tree.querySelectorAll('.wordle-tree-light-wire').length,
    ).toBeGreaterThan(0);
  }
});
