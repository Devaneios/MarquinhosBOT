import type { WordleTheme } from '@marquinhos/contracts/wordle';
import { useEffect, useId, useState } from 'react';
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
  const [verified, setVerified] = useState<{
    token: string;
    guildId: string;
  } | null>(null);
  const labelId = useId();
  const [draft, setDraft] = useState(theme);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    void getWordleTheme(token, guildId, true)
      .then((value) => {
        if (active) {
          setDraft(value);
          setVerified({ token, guildId });
        }
      })
      .catch(() => {
        if (active) setVerified(null);
      });
    return () => {
      active = false;
    };
  }, [token, guildId]);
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
  if (verified?.token !== token || verified.guildId !== guildId) return null;
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="relative isolate min-w-0 px-4 py-3"
    >
      <div
        aria-hidden="true"
        className="notch-6 pointer-events-none absolute inset-0 -z-10 border border-marquinhos-border bg-white/5"
      />
      <p id={labelId} className="font-pixel text-sm text-marquinhos-text">
        {t('guildThemeLabel')}
      </p>
      <p className="mb-3 text-sm text-marquinhos-text-dim">
        {t('guildThemeDescription')}
      </p>
      {verified && (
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
    </div>
  );
}
