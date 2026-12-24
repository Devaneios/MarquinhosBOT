import { ListItem } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/ListItem',
  component: ListItem,
  args: { children: 'Luna', description: 'Disponível' },
  render: (args) => (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
      <ListItem {...args} />
    </ul>
  ),
} satisfies Meta<typeof ListItem>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
