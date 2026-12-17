import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { DevConsole } from './DevConsole';

function LogDuringRender() {
  console.warn('render warning');
  return null;
}

describe('DevConsole buffered logging', () => {
  it('defers state updates via microtask when logging occurs during render', async () => {
    const origWarn = console.warn;
    console.warn = () => {};
    try {
      let view!: ReturnType<typeof render>;
      await act(async () => {
        view = render(
          <>
            <DevConsole />
            <LogDuringRender />
          </>,
        );
      });
      // Now DevConsole's effect has wrapped console.warn; re-render to log during render.
      await act(async () => {
        view.rerender(
          <>
            <DevConsole />
            <LogDuringRender />
          </>,
        );
        await Promise.resolve();
      });

      const button = screen.getByRole('button', { name: 'Open dev console' });
      await act(async () => {
        button.click();
      });
      expect(screen.getByText(/render warning/)).toBeTruthy();
    } finally {
      console.warn = origWarn;
    }
  });
});
