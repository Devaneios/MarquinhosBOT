import { type ComponentProps, type ReactNode } from 'react';
import { Icon } from '../icon/Icon';
export function Disclosure({
  label,
  disabled,
  children,
  className = '',
  ...props
}: ComponentProps<'details'> & { label: ReactNode; disabled?: boolean }) {
  return (
    <details {...props} className={'mq-disclosure ' + className}>
      <summary
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onClick={(e) => {
          if (disabled) e.preventDefault();
        }}
      >
        <Icon name="Right" />
        <Icon name="Down" />
        {label}
      </summary>
      <div>{children}</div>
    </details>
  );
}
