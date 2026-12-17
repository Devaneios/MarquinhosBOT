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
      expect(window.getAttribute('aria-hidden')).toBe('true');
      return id;
    });
    expect(new Set(ids).size).toBe(2);
  });
});
