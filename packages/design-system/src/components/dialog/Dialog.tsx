import { useEffect, useId, useRef, type ReactNode } from 'react';
import { variants } from '../../penpot';
import { Icon } from '../icon/Icon';
/** Controlled native modal. The caller updates open on dismissal and owns footer actions. */
export function Dialog({
  open,
  onDismiss,
  onBack,
  title,
  children,
  actions,
  icon,
  intent = 'Notice',
}: {
  children: ReactNode;
  open: boolean;
  onDismiss: () => void;
  onBack?: () => void;
  title: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  intent?: (typeof variants.Dialog.Intent)[number];
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const el = ref.current!;
    if (open) el.showModal();
    else el.close();
    return () => el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className="mq-dialog"
      data-intent={intent}
      onCancel={(e) => {
        e.preventDefault();
        onDismiss();
      }}
    >
      <header>
        {onBack && (
          <button type="button" aria-label="Voltar" onClick={onBack}>
            <Icon name="Left" />
          </button>
        )}
        {icon}
        <h2 id={id}>{title}</h2>
        <button type="button" aria-label="Fechar" onClick={onDismiss}>
          <Icon name="Close" />
        </button>
      </header>
      <div>{children}</div>
      {actions && <footer>{actions}</footer>}
    </dialog>
  );
}
