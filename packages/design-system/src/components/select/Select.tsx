import { useId, type ComponentProps } from 'react';
import { Icon } from '../icon/Icon';
import { InputFrame, type InputMeta } from '../input-frame/InputFrame';
export function Select({
  id,
  label,
  hint,
  error,
  size,
  ...props
}: InputMeta & Omit<ComponentProps<'select'>, 'size' | 'multiple'>) {
  const uid = useId(),
    key = id ?? uid;
  return (
    <InputFrame {...{ label, hint, error, size }} id={key}>
      <div>
        <select
          {...props}
          id={key}
          aria-invalid={!!error}
          aria-describedby={key + '-hint'}
        />
        <Icon name="Down" />
      </div>
    </InputFrame>
  );
}
