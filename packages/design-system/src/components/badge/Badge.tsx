import { type ReactNode } from 'react';
import { variants } from '../../penpot';
import { Icon } from '../icon/Icon';
type Tone = (typeof variants.Badge.Tone)[number];
export function Badge({
  children,
  tone = 'Neutral',
  style = 'Soft',
}: {
  children: ReactNode;
  tone?: Tone;
  style?: (typeof variants.Badge.Style)[number];
}) {
  return (
    <span className="mq-badge" data-tone={tone} data-style={style}>
      <Icon
        name={
          tone === 'Neutral'
            ? 'Pause'
            : tone === 'Danger'
              ? 'Close'
              : tone === 'Success'
                ? 'Check'
                : tone
        }
      />
      {children}
    </span>
  );
}
