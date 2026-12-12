import { chips } from '@marquinhos/contracts/activity/games/blackjack';
import { useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

type Chip = (typeof chips)[number];

export function BettingSpot({
  bet,
  coins,
  locked,
  finished,
  select,
  deal,
}: {
  bet: Chip;
  coins: number;
  locked: boolean;
  finished: boolean;
  select: (value: Chip) => void;
  deal: (value: Chip) => void;
}) {
  const { t } = useTranslation('games', { keyPrefix: 'blackjack' });
  const spot = useRef<HTMLButtonElement>(null);
  const dragged = useRef(false);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const [drag, setDrag] = useState<{
    value: Chip;
    x: number;
    y: number;
    over: boolean;
  }>();
  function inside(e: PointerEvent) {
    const box = spot.current!.getBoundingClientRect();
    return (
      Math.hypot(
        ((e.clientX - box.left) * 2) / box.width - 1,
        ((e.clientY - box.top) * 2) / box.height - 1,
      ) <= 1
    );
  }
  function cancel() {
    origin.current = null;
    setDrag(undefined);
  }
  return (
    <div className="bj-bets">
      <div className="bj-chips">
        {chips.map((value) => (
          <button
            key={value}
            type="button"
            data-chip={value}
            disabled={locked || coins < value}
            aria-pressed={bet === value}
            onClick={(e) => {
              if (!dragged.current || e.detail === 0) select(value);
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              dragged.current = false;
              e.currentTarget.setPointerCapture(e.pointerId);
              origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            }}
            onPointerMove={(e) => {
              const start = origin.current;
              if (!start || start.id !== e.pointerId) return;
              const x = e.clientX - start.x,
                y = e.clientY - start.y;
              if (!dragged.current && Math.hypot(x, y) < 7) return;
              dragged.current = true;
              setDrag({ x, y, value, over: inside(e) });
            }}
            onPointerUp={(e) => {
              if (origin.current?.id !== e.pointerId) return;
              if (dragged.current && inside(e) && !locked && coins >= value) {
                select(value);
                deal(value);
              }
              cancel();
            }}
            onLostPointerCapture={cancel}
            onPointerCancel={cancel}
          >
            {value}
            {drag?.value === value && (
              <i
                aria-hidden="true"
                style={{
                  transform: 'translate(' + drag.x + 'px,' + drag.y + 'px)',
                }}
              >
                {value}
              </i>
            )}
          </button>
        ))}
      </div>
      <button
        type="button"
        ref={spot}
        className="bj-spot"
        data-over={!!drag?.over}
        disabled={locked || coins < bet}
        onClick={() => deal(bet)}
      >
        {finished ? t('again', { bet }) : t('deal', { bet })}
      </button>
    </div>
  );
}
