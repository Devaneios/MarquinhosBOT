import { Button, Dialog } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
function DialogExample(args: ComponentProps<typeof Dialog>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Abrir diálogo</Button>
      <Dialog
        {...args}
        open={open}
        onDismiss={() => setOpen(false)}
        actions={<Button onClick={() => setOpen(false)}>Concluir</Button>}
      />
    </>
  );
}

const meta = {
  title: 'Componentes/Dialog',
  component: Dialog,
  args: {
    open: false,
    title: 'Nova coleção',
    children: 'Escolha um nome para a coleção.',
    onDismiss: () => {},
  },
  render: (args) => <DialogExample {...args} />,
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
