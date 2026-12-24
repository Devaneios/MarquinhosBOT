import { useId, useRef, type ComponentProps } from 'react';
import { Icon } from '../icon/Icon';
import { InputFrame, type InputMeta } from '../input-frame/InputFrame';
type InputProps = InputMeta &
  Omit<ComponentProps<'input'>, 'size' | 'children'>;
/** When provided, onClear must reset the caller's controlled search value. */
export function Field({
  id,
  label,
  hint,
  error,
  size,
  onClear,
  type = 'text',
  ...props
}: InputProps & { onClear?: () => void }) {
  const uid = useId(),
    key = id ?? uid,
    search = type === 'search',
    wrap = useRef<HTMLDivElement>(null);
  return (
    <InputFrame {...{ label, hint, error, size }} id={key}>
      <div ref={wrap}>
        {search && <Icon name="Search" />}
        <input
          {...props}
          id={key}
          type={type}
          aria-invalid={!!error}
          aria-describedby={key + '-hint'}
        />
        {error && <Icon name="Warning" />}
        {search && onClear && !!props.value && (
          <button
            type="button"
            aria-label="Limpar busca"
            disabled={props.disabled || props.readOnly}
            onClick={() => {
              onClear();
              wrap.current?.querySelector('input')?.focus();
            }}
          >
            <Icon name="Close" />
          </button>
        )}
      </div>
    </InputFrame>
  );
}
