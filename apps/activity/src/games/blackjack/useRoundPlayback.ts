import type {
  BlackjackAction,
  BlackjackState,
} from '@marquinhos/contracts/activity/games/blackjack';
import { useEffect, useEffectEvent, useState } from 'react';
import type { Cue } from './dealerSpeech';
import { roundFrames, type Frame } from './roundTiming';

interface Playback {
  frames: Frame[];
  reactions: Cue[];
}

export function useRoundPlayback(speak: (cue: Cue, ...rest: Cue[]) => void) {
  const [playback, setPlayback] = useState<Playback>();
  const frame = playback?.frames[0];
  const react = useEffectEvent(([first, ...rest]: Cue[]) => {
    if (first) speak(first, ...rest);
  });
  useEffect(() => {
    if (!playback || !frame) return;
    const timer = setTimeout(() => {
      const remaining = playback.frames.slice(1);
      if (remaining[0]?.phase === 'reaction') react(playback.reactions);
      if (
        frame.phase !== 'dealerTurn' &&
        remaining[0]?.phase === 'dealerTurn' &&
        remaining[1]?.phase === 'dealerTurn'
      )
        react(['dealerDraw']);
      setPlayback(
        remaining.length ? { ...playback, frames: remaining } : undefined,
      );
    }, frame.duration);
    const skip = () => {
      if (document.hidden) setPlayback(undefined);
    };
    document.addEventListener('visibilitychange', skip);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', skip);
    };
  }, [playback, frame]);
  return {
    frame,
    stop: () => setPlayback(undefined),
    start(
      before: BlackjackState,
      next: BlackjackState,
      action: BlackjackAction,
      reactions: Cue[],
    ) {
      speak(action.kind);
      setPlayback({ frames: roundFrames(before, next, action), reactions });
    },
  };
}
