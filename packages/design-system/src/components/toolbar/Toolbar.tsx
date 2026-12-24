import { type ReactNode } from 'react';
import { variants } from '../../penpot';
export function Toolbar({
  label,
  children,
  mode = 'Navigation',
}: {
  children: ReactNode;
  label: string;
  mode?: (typeof variants.Toolbar.Mode)[number];
}) {
  return (
    <div
      role="group"
      className="mq-toolbar"
      aria-label={label}
      data-mode={mode}
    >
      {children}
    </div>
  );
}
