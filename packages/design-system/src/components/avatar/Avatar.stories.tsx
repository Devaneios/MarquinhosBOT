import { Avatar } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Avatar',
  component: Avatar,
  args: { label: 'Luna', presence: 'Online' },
} satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
