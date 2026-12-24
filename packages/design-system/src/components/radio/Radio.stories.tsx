import { Radio } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Radio',
  component: Radio,
  args: { label: 'Amigos', name: 'audience', defaultChecked: true },
} satisfies Meta<typeof Radio>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
