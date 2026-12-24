import { Banner, Button } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Banner',
  component: Banner,
  args: {
    title: 'Atualização',
    children: 'Novo recorde',
    action: <Button size="S">Ver detalhes</Button>,
  },
} satisfies Meta<typeof Banner>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Success: Story = { args: { tone: 'Success', action: undefined } };
