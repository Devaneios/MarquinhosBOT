import { type ReactNode } from 'react';
import type { Size } from '../button/Button';
export type InputMeta = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  size?: Size;
};
export function InputFrame({
  label,
  hint,
  error,
  size = 'M',
  id,
  children,
}: { id: string; children: ReactNode } & InputMeta) {
  return (
    <div className="mq-field" data-size={size}>
      <label htmlFor={id}>{label}</label>
      {children}
      <small id={id + '-hint'} role={error ? 'alert' : undefined}>
        {error || hint}
      </small>
    </div>
  );
}
