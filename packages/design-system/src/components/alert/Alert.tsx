import { type ReactNode } from 'react';
import { variants } from '../../penpot';
import { Icon } from '../icon/Icon';
type Message = { title: ReactNode; children?: ReactNode; icon?: ReactNode };
type Tone = (typeof variants.Alert.Tone)[number];
export function Alert({
  tone = 'Info',
  title,
  children,
  icon,
}: Message & { tone?: Tone }) {
  return (
    <div
      className="mq-alert"
      data-tone={tone}
      role={tone === 'Danger' ? 'alert' : 'status'}
    >
      <strong>
        {icon ?? (
          <Icon
            name={
              tone === 'Success'
                ? 'Check'
                : tone === 'Info'
                  ? 'Info'
                  : tone === 'Danger'
                    ? 'Close'
                    : 'Warning'
            }
          />
        )}
        {title}
      </strong>
      {children}
    </div>
  );
}
