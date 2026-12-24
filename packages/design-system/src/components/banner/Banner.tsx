import { useId, type ReactNode } from 'react';
import { banner, dismiss, variants } from '../../penpot';
import { Icon } from '../icon/Icon';
type Message = { title: ReactNode; children?: ReactNode; icon?: ReactNode };
type Tone = (typeof variants.Banner.Tone)[number];
function Frame({ tone, expanded }: { tone: Tone; expanded: boolean }) {
  const id = useId();
  return (
    <svg
      aria-hidden
      viewBox={expanded ? '0 0 400 97' : '0 0 400 73'}
      preserveAspectRatio="none"
    >
      {banner[`${tone}${expanded ? 'Yes' : 'No'}`].map((layer, i) => {
        const g = 'gradient' in layer ? layer.gradient : null,
          key = id + '-' + i;
        return (
          <g key={key} transform={`translate(${layer.box[0]} ${layer.box[1]})`}>
            {g && (
              <linearGradient
                id={key}
                x1={g.startX}
                x2={g.endX}
                y1={g.startY}
                y2={g.endY}
              >
                {g.stops.map((s, j) => (
                  <stop
                    key={j}
                    offset={s.offset}
                    stopColor={s.color}
                    stopOpacity={s.opacity}
                  />
                ))}
              </linearGradient>
            )}
            <path
              d={layer.path}
              opacity={layer.opacity}
              fill={'color' in layer ? layer.color : 'url(#' + key + ')'}
            />
          </g>
        );
      })}
    </svg>
  );
}
/** The caller owns notification lifetime, queue and dismissal. */
export function Banner({
  title,
  tone = 'Neutral',
  children,
  icon,
  action,
  onDismiss,
}: Message & { tone?: Tone; action?: ReactNode; onDismiss?: () => void }) {
  return (
    <div className="mq-banner" data-tone={tone}>
      <Frame tone={tone} expanded={!!action} />
      <span className="mq-socket">
        {icon ?? (
          <Icon
            name={
              tone === 'Danger'
                ? 'Close'
                : tone === 'Warning'
                  ? 'Warning'
                  : tone === 'Info'
                    ? 'Info'
                    : 'Check'
            }
          />
        )}
      </span>
      <div className="mq-copy">
        <div role="status">
          <strong>{title}</strong>
          {children}
        </div>
        {action}
      </div>
      {onDismiss && (
        <button type="button" aria-label="Fechar" onClick={onDismiss}>
          <svg aria-hidden width="10" height="10" viewBox="0 0 10 10">
            <path d={dismiss} fill="currentColor" />
          </svg>
        </button>
      )}
    </div>
  );
}
