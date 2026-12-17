import { HttpError } from '@marquinhos/api-client/browser';
import type { WordleTheme } from '@marquinhos/contracts/wordle';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getWordleTheme } from '../api/wordleThemeApi';

export function WordleThemeSettings({
  token,
  guildId,
  theme,
  onSave,
}: {
  token: string;
  guildId: string;
  theme: WordleTheme;
  onSave: (theme: WordleTheme) => Promise<void>;
}) {
  const { t } = useTranslation('wordle');
  const [access, setAccess] = useState<
    'loading' | 'admin' | 'member' | 'error'
  >('loading');
  const [draft, setDraft] = useState(theme);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void getWordleTheme(token, guildId, true)
      .then((value) => {
        if (active) {
          setDraft(value);
          setAccess('admin');
        }
      })
      .catch((reason: unknown) => {
        if (active)
          setAccess(
            reason instanceof HttpError && reason.status === 403
              ? 'member'
              : 'error',
          );
      });
    return () => {
      active = false;
    };
  }, [token, guildId, attempt]);
  async function save() {
    setSaving(true);
    setError(false);
    setSaved(false);
    try {
      await onSave(draft);
      setSaved(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  if (access === 'member') return null;
  return (
    <fieldset className="notch-6 border border-marquinhos-border bg-white/5 px-4 py-3">
      <legend className="font-pixel text-sm text-marquinhos-text">
        {t('guildThemeLabel')}
      </legend>
      <p className="mb-3 text-sm text-marquinhos-text-dim">
        {t('guildThemeDescription')}
      </p>
      {access === 'loading' && <p role="status">{t('guildThemeLoading')}</p>}
      {access === 'error' && (
        <div>
          <p role="alert">{t('guildThemeUnavailable')}</p>
          <button
            type="button"
            onClick={() => {
              setAccess('loading');
              setAttempt((n) => n + 1);
            }}
          >
            {t('guildThemeRetry')}
          </button>
        </div>
      )}
      {access === 'admin' && (
        <>
          <label className="flex flex-col gap-2 text-sm">
            {t('guildThemeLabel')}
            <select
              className="border border-marquinhos-border bg-[#1c1b1c] p-2 text-marquinhos-text"
              value={draft}
              disabled={saving}
              onChange={(event) => {
                setDraft(event.target.value as WordleTheme);
                setSaved(false);
              }}
            >
              <option value="default">{t('guildThemeDefault')}</option>
              <option value="christmas">{t('guildThemeChristmas')}</option>
            </select>
          </label>
          <button
            type="button"
            className="mt-3 border border-marquinhos-border px-3 py-2 text-sm"
            disabled={saving || draft === theme}
            onClick={() => void save()}
          >
            {t(saving ? 'savingSettings' : 'guildThemeSave')}
          </button>
          {error && (
            <p role="alert" className="text-marquinhos-danger">
              {t('settingsSaveError')}
            </p>
          )}
          {saved && <p role="status">{t('guildThemeSaved')}</p>}
        </>
      )}
    </fieldset>
  );
}
