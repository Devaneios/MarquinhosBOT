import '@/i18n';
import { act, render } from '@testing-library/react';
import { expect, it, mock } from 'bun:test';
import { StrictMode } from 'react';

it('starts Pixi once per canvas in StrictMode and releases a late initialization', async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const init = mock(() => pending);
  const destroy = mock(() => {});
  mock.module('pixi.js', () => ({
    Texture: {},
    Application: class {
      init = init;
      destroy = destroy;
    },
  }));
  mock.module('./tableArt', () => ({ loadTableArt: async () => {} }));
  const paint = mock(() => {});
  mock.module('./tableScene', () => ({ renderTable: paint }));
  const { BlackjackCanvas } = await import('./BlackjackCanvas');
  const view = render(
    <StrictMode>
      <BlackjackCanvas
        state={undefined}
        bet={20}
        stake={20}
        net={0}
        status=""
        hidden={false}
        fast={false}
        locked
        face="smile"
        line={undefined}
        select={() => {}}
        deal={() => {}}
        move={() => {}}
      />
    </StrictMode>,
  );
  await act(async () => {
    await Promise.resolve();
  });
  expect(init).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(destroy).not.toHaveBeenCalled();
  finish();
  await pending;
  expect(destroy).toHaveBeenCalledTimes(1);
  expect(paint).not.toHaveBeenCalled();
});
