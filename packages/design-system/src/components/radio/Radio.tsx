import { Choice, type ChoiceProps } from '../choice/Choice';
export function Radio(props: ChoiceProps) {
  return <Choice {...props} kind="Radio" />;
}
