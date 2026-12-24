import { Field } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Field',
  component: Field,
  args: { label: 'Busca', type: 'search', placeholder: 'Digite um nome' },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Error: Story = { args: { error: 'Confira o valor informado' } };
