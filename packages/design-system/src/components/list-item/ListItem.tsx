import { type ReactNode } from 'react';
/** Place independent actions in trailing. The row itself is not a button. */
export function ListItem({
  leading,
  children,
  description,
  trailing,
  current,
}: {
  children: ReactNode;
  leading?: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  current?: boolean;
}) {
  return (
    <li className="mq-item" aria-current={current}>
      {leading != null && <span className="mq-leading">{leading}</span>}
      <div>
        {children}
        {description && <small>{description}</small>}
      </div>
      {trailing != null && <span className="mq-trailing">{trailing}</span>}
    </li>
  );
}
