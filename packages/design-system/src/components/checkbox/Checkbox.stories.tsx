import { Checkbox } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Checkbox',
  component: Checkbox,
  args: { label: 'Exibir dicas', defaultChecked: true },
} satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Mixed: Story = { args: { mixed: true } };
