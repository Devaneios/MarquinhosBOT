import { useId } from 'react';
import { Icon } from '../icon/Icon';
/** A single native radio group. Use a distinct name for each group within a form. */
export function SegmentedControl({
  label,
  options,
  name,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly { value: string; label: string; disabled?: boolean }[];
  name?: string;
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset className="mq-segments" aria-label={label} disabled={disabled}>
      {options.map((o) => (
        <label key={o.value}>
          <input
            type="radio"
            name={name ?? id}
            disabled={o.disabled}
            checked={value === o.value}
            value={o.value}
            onChange={() => onChange(o.value)}
          />
          <span>
            {o.label}
            {o.disabled && <Icon name="Lock" />}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
