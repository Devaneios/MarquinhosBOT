import { useEffect, useRef, useState } from 'react';

export function CoinBalance({ coins }: { coins: number }) {
  if (
    !window.requestAnimationFrame ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
    return <b aria-label={String(coins)}>{coins}</b>;
  return <AnimatedBalance coins={coins} />;
}

function AnimatedBalance({ coins }: { coins: number }) {
  const [value, setValue] = useState(coins);
  const current = useRef(coins);
  useEffect(() => {
    const from = current.current;
    if (from === coins) return;
    const start = performance.now();
    let frame: number;
    function step(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / 400));
      current.current = Math.round(from + (coins - from) * t);
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [coins]);
  return <b aria-label={String(coins)}>{value}</b>;
}
