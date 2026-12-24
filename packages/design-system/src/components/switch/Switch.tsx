import { Choice, type ChoiceProps } from '../choice/Choice';
export function Switch(props: ChoiceProps) {
  return <Choice {...props} kind="Switch" />;
}
