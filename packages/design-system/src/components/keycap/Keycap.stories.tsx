import { Keycap } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Keycap',
  component: Keycap,
  args: { children: 'A', kind: 'Correct', preview: 'A' },
} satisfies Meta<typeof Keycap>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
