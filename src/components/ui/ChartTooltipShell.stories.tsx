import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChartTooltipShell } from './ChartTooltipShell';

const meta = {
  title: 'ui/ChartTooltipShell',
  component: ChartTooltipShell,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="w-fit">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChartTooltipShell>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary A date over its figure. */
export const Readout: Story = {
  args: {
    children: (
      <>
        <p>12 Dec</p>
        <p className="text-text">4.2M ISK</p>
      </>
    ),
  },
};
