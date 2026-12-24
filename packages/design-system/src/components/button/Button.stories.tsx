import { Button } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Button',
  component: Button,
  args: { children: 'Adicionar', leading: 'Plus' },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Pending: Story = { args: { pending: true } };
export const Disabled: Story = { args: { disabled: true } };
export const Danger: Story = { args: { tone: 'Danger', children: 'Excluir' } };
