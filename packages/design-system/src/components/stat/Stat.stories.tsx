import { Stat } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Stat',
  component: Stat,
  args: { label: 'Dia', children: '1.280', trend: 'Up', delta: '+12' },
} satisfies Meta<typeof Stat>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
