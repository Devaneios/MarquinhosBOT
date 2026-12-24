import { Disclosure } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Disclosure',
  component: Disclosure,
  args: { label: 'Detalhes', children: 'A coleção tem três itens.' },
} satisfies Meta<typeof Disclosure>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
