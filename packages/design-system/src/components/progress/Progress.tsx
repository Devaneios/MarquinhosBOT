import { Icon } from '../icon/Icon';
/** Countdown values and max are seconds. Omit value for indeterminate progress. */
export function Progress({
  label,
  value,
  max = 100,
  mode = 'segmented',
  urgent = false,
}: {
  label: string;
  value?: number;
  max?: number;
  mode?: 'continuous' | 'segmented' | 'countdown';
  urgent?: boolean;
}) {
  const timed = mode === 'countdown',
    limit = Number.isFinite(max) && max > 0 ? max : 100,
    n =
      value === undefined || !Number.isFinite(value)
        ? undefined
        : Math.max(0, Math.min(value, limit)),
    percent = n === undefined ? undefined : (100 * n) / limit;
  const text =
    n === undefined
      ? label
      : timed
        ? [Math.floor(n / 60), Math.floor(n % 60)]
            .map((v) => String(v).padStart(2, '0'))
            .join(':')
        : Math.round(percent!) + '%';
  return (
    <div
      className="mq-progress"
      data-mode={mode}
      data-tone={
        timed
          ? urgent || n === 0
            ? 'Danger'
            : 'Warning'
          : mode === 'continuous' || percent === 100
            ? 'Success'
            : 'Warning'
      }
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={n}
      aria-valuetext={text}
    >
      {text}
      {(urgent || (timed && n === 0)) && <Icon name="Warning" />}
      {percent === 100 && !timed && <Icon name="Check" />}
      <div>
        {mode === 'segmented' ? (
          Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              style={
                {
                  '--filled':
                    (percent === undefined
                      ? i >= 3 && i < 6
                        ? 100
                        : 0
                      : Math.min(100, Math.max(0, (percent - i * 10) * 10))) +
                    '%',
                } as React.CSSProperties
              }
            />
          ))
        ) : (
          <span
            style={{ width: percent === undefined ? '30%' : percent + '%' }}
          />
        )}
      </div>
    </div>
  );
}
