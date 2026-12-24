import { type ComponentProps, type ReactNode } from 'react';
import { Icon } from '../icon/Icon';
export type ChoiceProps = Omit<
  ComponentProps<'input'>,
  'type' | 'children' | 'role'
> & { label: ReactNode; description?: ReactNode };
export function Choice({
  kind,
  label,
  description,
  mixed,
  checked,
  defaultChecked,
  onChange,
  className = '',
  ...props
}: ChoiceProps & { kind: 'Switch' | 'Checkbox' | 'Radio'; mixed?: boolean }) {
  return (
    <label className={'mq-choice-row ' + className}>
      <input
        {...props}
        type={kind === 'Radio' ? 'radio' : 'checkbox'}
        role={kind === 'Switch' ? 'switch' : undefined}
        checked={checked}
        defaultChecked={defaultChecked}
        onChange={onChange}
        ref={(node) => {
          if (node) node.indeterminate = !!mixed;
          const r = props.ref;
          if (typeof r === 'function') return r(node);
          if (r) r.current = node;
        }}
      />
      <span
        className="mq-choice"
        aria-hidden
        data-kind={kind}
        data-value="Off"
      />
      <span className="mq-choice" aria-hidden data-kind={kind} data-value="On">
        {kind === 'Checkbox' && <Icon name="Check" />}
      </span>
      {kind === 'Checkbox' && (
        <span
          className="mq-choice"
          aria-hidden
          data-kind={kind}
          data-value="Mixed"
        />
      )}
      {label != null && (
        <span>
          {label}
          {description && <small>{description}</small>}
        </span>
      )}
    </label>
  );
}
