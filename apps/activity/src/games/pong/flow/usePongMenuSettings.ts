import {
  bestOfSchema,
  botDifficultySchema,
  pongRulesetIdSchema,
  winScoreSchema,
  type BestOf,
  type BotDifficulty,
  type PongRulesetId,
  type WinScore,
} from '@marquinhos/contracts/activity/pong/types';
import { useState } from 'react';
import { z } from 'zod';

const STORAGE_KEY = 'pong-menu-settings';

const storedSettingsSchema = z.object({
  difficulty: botDifficultySchema.catch('normal'),
  winScore: winScoreSchema.catch(11),
  sound: z.boolean().catch(true),
  ruleset: pongRulesetIdSchema.catch('classic-1v1'),
  bestOf: bestOfSchema.catch(1),
  ranked: z.boolean().catch(false),
});

type StoredSettings = z.infer<typeof storedSettingsSchema>;

const DEFAULT_SETTINGS: StoredSettings = storedSettingsSchema.parse({});

function loadStoredSettings(): StoredSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = storedSettingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveStoredSettings(settings: StoredSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage unavailable (e.g. private mode) — settings just won't persist.
  }
}

export interface PongMenuSettings {
  difficulty: BotDifficulty;
  setDifficulty: (difficulty: BotDifficulty) => void;
  winScore: WinScore;
  setWinScore: (winScore: WinScore) => void;
  sound: boolean;
  setSound: (sound: boolean) => void;
  ruleset: PongRulesetId;
  setRuleset: (ruleset: PongRulesetId) => void;
  bestOf: BestOf;
  setBestOf: (bestOf: BestOf) => void;
  ranked: boolean;
  setRanked: (ranked: boolean) => void;
}

export function usePongMenuSettings(): PongMenuSettings {
  const [settings, setSettings] = useState<StoredSettings>(loadStoredSettings);

  const update = (patch: Partial<StoredSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveStoredSettings(next);
      return next;
    });
  };

  return {
    difficulty: settings.difficulty,
    setDifficulty: (difficulty) => update({ difficulty }),
    winScore: settings.winScore,
    setWinScore: (winScore) => update({ winScore }),
    sound: settings.sound,
    setSound: (sound) => update({ sound }),
    ruleset: settings.ruleset,
    setRuleset: (ruleset) => update({ ruleset }),
    bestOf: settings.bestOf,
    setBestOf: (bestOf) => update({ bestOf }),
    ranked: settings.ranked,
    setRanked: (ranked) => update({ ranked }),
  };
}
