import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createPicker, expressions, type Cue } from './dealerSpeech';

export function useDealerSpeech(enabled: boolean, playing: boolean) {
  const { t } = useTranslation('games', { keyPrefix: 'blackjack.speech' });
  const [pick] = useState(createPicker);
  const [speech, setSpeech] = useState<{ line: string; face: string }>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function speak(cue: Cue, ...follow: Cue[]) {
    clearTimeout(timer.current);
    if (document.hidden) return;
    const lines = t(cue, { returnObjects: true }) as string[];
    const line = pick(cue, lines);
    setSpeech({ line, face: expressions[cue][lines.indexOf(line)] ?? 'smile' });
    timer.current = setTimeout(
      () => {
        const [next, ...rest] = follow;
        if (next) speak(next, ...rest);
        else setSpeech(undefined);
      },
      follow.length ? 2100 : 5200,
    );
  }
  const idle = useEffectEvent(() => speak(playing ? 'thinking' : 'idle'));
  useEffect(() => {
    let pause: ReturnType<typeof setTimeout>;
    function chatter() {
      idle();
      pause = setTimeout(chatter, 40000);
    }
    function reset() {
      clearTimeout(pause);
      if (document.hidden) {
        clearTimeout(timer.current);
        setSpeech(undefined);
      } else if (enabled) pause = setTimeout(chatter, 25000);
    }
    reset();
    document.addEventListener('visibilitychange', reset);
    document.addEventListener('pointerdown', reset);
    document.addEventListener('keydown', reset);
    return () => {
      clearTimeout(pause);
      document.removeEventListener('visibilitychange', reset);
      document.removeEventListener('pointerdown', reset);
      document.removeEventListener('keydown', reset);
    };
  }, [enabled, playing]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { line: speech?.line, face: speech?.face ?? 'smile', speak };
}
