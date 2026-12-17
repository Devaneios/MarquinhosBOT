import '@/i18n';
import { HttpError } from '@marquinhos/api-client/browser';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, mock } from 'bun:test';

const getTheme = mock(async () => 'default' as 'default' | 'christmas');
mock.module('../api/wordleThemeApi', () => ({ getWordleTheme: getTheme }));
const { WordleThemeSettings } = await import('./WordleThemeSettings');

beforeEach(() => {
  getTheme.mockReset();
  getTheme.mockResolvedValue('default');
});

describe('WordleThemeSettings', () => {
  it('keeps the option hidden until permission is confirmed', async () => {
    let confirm!: (value: 'default') => void;
    getTheme.mockReturnValueOnce(
      new Promise<'default'>((resolve) => {
        confirm = resolve;
      }),
    );
    const view = render(
      <WordleThemeSettings
        token="token"
        guildId="123"
        theme="default"
        onSave={async () => {}}
      />,
    );
    expect(view.container.querySelector('[role="group"]')).toBeNull();
    confirm('default');
    await screen.findByRole('combobox');
    getTheme.mockRejectedValueOnce(new Error('Discord unavailable'));
    view.rerender(
      <WordleThemeSettings
        token="token"
        guildId="456"
        theme="default"
        onSave={async () => {}}
      />,
    );
    expect(view.container.querySelector('[role="group"]')).toBeNull();
    await waitFor(() => expect(getTheme).toHaveBeenCalledTimes(2));
  });

  it('lets an administrator apply a server theme', async () => {
    const save = mock(async () => {});
    render(
      <WordleThemeSettings
        token="token"
        guildId="123"
        theme="default"
        onSave={save}
      />,
    );
    const select = await screen.findByRole('combobox', {
      name: /tema do servidor/i,
    });
    expect(getTheme).toHaveBeenCalledWith('token', '123', true);
    fireEvent.change(select, { target: { value: 'christmas' } });
    fireEvent.click(
      screen.getByRole('button', { name: /aplicar ao servidor/i }),
    );
    await waitFor(() => expect(save).toHaveBeenCalledWith('christmas'));
    expect((await screen.findByRole('status')).textContent).toMatch(
      /atualizado/i,
    );
  });

  it('hides controls from members and reports failed saves to administrators', async () => {
    getTheme.mockRejectedValueOnce(new HttpError(403, 'Forbidden'));
    const view = render(
      <WordleThemeSettings
        token="token"
        guildId="123"
        theme="default"
        onSave={async () => {}}
      />,
    );
    await waitFor(() =>
      expect(view.container.querySelector('[role="group"]')).toBeNull(),
    );
    view.unmount();
    const save = mock(async () => {
      throw new Error('unavailable');
    });
    render(
      <WordleThemeSettings
        token="token"
        guildId="123"
        theme="default"
        onSave={save}
      />,
    );
    fireEvent.change(await screen.findByRole('combobox'), {
      target: { value: 'christmas' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /aplicar ao servidor/i }),
    );
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /não foi possível/i,
    );
  });
});
