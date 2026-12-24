import { type ReactNode } from 'react';
import { variants } from '../../penpot';
import { Icon } from '../icon/Icon';
/** Interactive cards accept only noninteractive content. For nested actions pass a separate action slot. */
export function Card({
  mode = 'Static',
  eyebrow,
  children,
  action,
  onSelect,
}: {
  children: ReactNode;
  mode?: (typeof variants.Card.Mode)[number];
  eyebrow?: ReactNode;
  action?: ReactNode;
  onSelect?: () => void;
}) {
  const locked = mode.includes('Locked'),
    selected = mode.includes('Selected'),
    hidden = mode === 'Hidden';
  const content = (
    <>
      {eyebrow && <small>{eyebrow}</small>}
      {mode.startsWith('Compact') ? (
        <Icon name={locked ? 'Lock' : selected ? 'StarFill' : 'Star'} />
      ) : locked ? (
        <Icon name="Lock" />
      ) : hidden ? (
        <Icon name="More" />
      ) : mode === 'Disabled' ? (
        <Icon name="Pause" />
      ) : null}
      {selected && <Icon name="Check" />}
      {children}
    </>
  );
  if (onSelect && !action)
    return (
      <button
        className="mq-card"
        data-mode={mode}
        type="button"
        onClick={onSelect}
        disabled={locked || hidden || mode === 'Disabled'}
        aria-pressed={selected}
      >
        {content}
      </button>
    );
  return (
    <article className="mq-card" data-mode={mode}>
      {content}
      {!locked && !hidden && mode !== 'Disabled' && action}
    </article>
  );
}
