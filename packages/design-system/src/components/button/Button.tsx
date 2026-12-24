import { type ComponentProps } from 'react';
import { variants } from '../../penpot';
import { Icon, type IconName } from '../icon/Icon';
type NativeButton = ComponentProps<'button'>;
export type Size = (typeof variants.Button.Size)[number];
/** Use pressed for a persistent toggle. Pending prevents a second submission. */
export function Button({
  tone = 'Primary',
  size = 'M',
  pending,
  pressed,
  leading,
  trailing,
  children,
  disabled,
  className = '',
  ...props
}: NativeButton & {
  tone?: (typeof variants.Button.Tone)[number];
  size?: Size;
  pending?: boolean;
  pressed?: boolean;
  leading?: IconName;
  trailing?: IconName;
}) {
  const active = pressed ?? (tone === 'Toggle' ? false : undefined);
  return (
    <button
      type="button"
      {...props}
      className={'mq-button ' + className}
      data-size={size}
      data-tone={active === undefined ? tone : active ? 'Primary' : 'Secondary'}
      aria-pressed={active}
      aria-busy={pending}
      disabled={disabled || pending}
    >
      {leading && <Icon name={leading} />}
      {children}
      {pending
        ? '…'
        : active && !props['aria-label'] && !leading && <Icon name="Check" />}
      {trailing && <Icon name={trailing} />}
    </button>
  );
}
