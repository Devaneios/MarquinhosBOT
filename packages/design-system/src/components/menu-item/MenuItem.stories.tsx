import { Icon, MenuItem } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/MenuItem',
  component: MenuItem,
  args: { children: 'Preferências', leading: <Icon name="Right" /> },
} satisfies Meta<typeof MenuItem>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
