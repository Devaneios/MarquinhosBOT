import { Button, Toolbar } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Toolbar',
  component: Toolbar,
  args: {
    label: 'Ações',
    children: (
      <>
        <Button>Criar</Button>
        <Button tone="Secondary">Fixar</Button>
      </>
    ),
  },
} satisfies Meta<typeof Toolbar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
