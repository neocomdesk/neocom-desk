import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataGate } from './DataGate';

const meta = {
  title: 'shared/DataGate',
  component: DataGate,
  tags: ['autodocs'],
  args: {
    status: 'ok',
    title: 'Could not load your orders',
    children: <p className="text-sm">12 open orders</p>,
  },
} satisfies Meta<typeof DataGate>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ok: Story = {};

export const Busy: Story = { args: { status: 'busy' } };

export const Failed: Story = {
  args: { status: 'failed', hint: 'EVE did not answer. Try again.', onRetry: () => {} },
};
