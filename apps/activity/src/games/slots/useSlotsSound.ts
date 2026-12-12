import { useEffect, useRef } from 'react';
import { trajectory, type Motion } from './motion';
import { useSlotsPreference } from './useSlotsPreference';

export function useSlotsSound() {
  const context = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useSlotsPreference('sound');
  function silence() {
    const ctx = context.current;
    context.current = null;
    if (ctx) void ctx.close().catch(() => {});
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) silence();
    }
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      silence();
    };
  }, []);
  function tone(hz: number, duration = 0.07, delay = 0, volume = 0.04) {
    const ctx = context.current;
    if (!ctx || document.hidden) return;
    const at = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = hz;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + duration);
  }
  function pull() {
    if (!enabled) return;
    try {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      context.current ??= new Audio();
      void context.current.resume().catch(() => {});
      tone(180, 0.14);
      tone(100, 0.1, 0.05);
    } catch {
      setEnabled(false);
    }
  }
  function result(multiplier: number, moving: boolean, config: Motion) {
    if (!context.current) return;
    const end = moving ? trajectory(2, config).end / 1000 : 0;
    if (moving) {
      for (let i = 0; i < 3; i++) {
        const at = trajectory(i, config).end / 1000;
        tone(260 + i * 60, 0.18, at, 0.08);
        tone(85, 0.12, at + 0.015, 0.065);
        tone(1200, 0.035, at + 0.025, 0.025);
      }
      for (let t = 0.25; t < end - 0.2; t += 0.13)
        tone(125 + (Math.round(t * 10) % 3) * 16, 0.04, t, 0.014);
    }
    const notes =
      multiplier === 60 ? 7 : multiplier > 2 ? 4 : multiplier ? 2 : 0;
    [523, 659, 784, 1047, 1319, 1568, 2093]
      .slice(0, notes)
      .forEach((hz, i) => tone(hz, 0.35, end + 0.1 + i * 0.1));
  }
  return {
    enabled,
    pull,
    result,
    toggle() {
      if (enabled) silence();
      setEnabled(!enabled);
    },
  };
}
