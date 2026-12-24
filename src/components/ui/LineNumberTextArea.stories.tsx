import type { Meta, StoryObj } from '@storybook/react-vite';
import { LineNumberTextArea } from './LineNumberTextArea';

const meta = {
  title: 'ui/LineNumberTextArea',
  component: LineNumberTextArea,
  args: {
    'aria-label': 'Item list',
    rows: 6,
    value: 'Damage Control II\nDamge Controll\nScourge Light Missile x800',
    onChange: () => {},
  },
} satisfies Meta<typeof LineNumberTextArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** @summary A line the caller could not use has a red number on a red tint. */
export const WithErrorLine: Story = { args: { errorLines: new Set([2]) } };
