import { type ComponentProps, type ReactNode } from 'react';
export function MenuItem({
  leading,
  trailing,
  selected,
  children,
  className = '',
  ...props
}: ComponentProps<'button'> & {
  leading?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      className={'mq-menu ' + className}
      aria-pressed={selected}
    >
      {leading}
      <span>{children}</span>
      {trailing}
    </button>
  );
}
