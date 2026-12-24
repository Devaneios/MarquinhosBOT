import { Select } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Select',
  component: Select,
  args: {
    label: 'Ordenar',
    children: (
      <>
        <option value="recent">Mais recentes</option>
        <option value="old">Mais antigos</option>
      </>
    ),
  },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
