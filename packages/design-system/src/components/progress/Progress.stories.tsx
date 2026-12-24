import { Progress } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Componentes/Progress',
  component: Progress,
  args: { label: 'Progresso', value: 60 },
} satisfies Meta<typeof Progress>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Countdown: Story = {
  args: { mode: 'countdown', value: 8, max: 60, urgent: true },
};
