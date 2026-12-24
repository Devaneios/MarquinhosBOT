import { type ComponentProps } from 'react';
import { variants } from '../../penpot';
type NativeButton = ComponentProps<'button'>;
/** The unit defaults to 40px and can be overridden via --mq-key-unit. */
export function Keycap({
  kind = 'Unused',
  pressed,
  preview,
  children,
  className = '',
  ...props
}: NativeButton & {
  kind?: (typeof variants.Keycap.Kind)[number];
  pressed?: boolean;
  preview?: string;
}) {
  return (
    <button
      type="button"
      {...props}
      className={'mq-key ' + className}
      data-kind={kind}
      data-pressed={pressed}
      data-preview={
        ['Medium', 'Space', 'Wide'].includes(kind) ? undefined : preview
      }
    >
      <span>
        <span>{children}</span>
      </span>
    </button>
  );
}
