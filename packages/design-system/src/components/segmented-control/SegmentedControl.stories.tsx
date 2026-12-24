import { SegmentedControl } from '@marquinhos/design-system';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
function SegmentedExample(args: ComponentProps<typeof SegmentedControl>) {
  const [value, setValue] = useState(args.value);
  return <SegmentedControl {...args} value={value} onChange={setValue} />;
}

const meta = {
  title: 'Componentes/SegmentedControl',
  component: SegmentedControl,
  args: {
    label: 'Período',
    options: [
      { value: 'day', label: 'Dia' },
      { value: 'week', label: 'Semana' },
      { value: 'month', label: 'Mês', disabled: true },
    ],
    onChange: () => {},
    value: 'day',
  },
  render: (args) => <SegmentedExample key={args.value} {...args} />,
} satisfies Meta<typeof SegmentedControl>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
