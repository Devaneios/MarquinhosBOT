import { Choice, type ChoiceProps } from '../choice/Choice';
export function Checkbox(props: ChoiceProps & { mixed?: boolean }) {
  return <Choice {...props} kind="Checkbox" />;
}
