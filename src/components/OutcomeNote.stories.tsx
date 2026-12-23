import type { Meta, StoryObj } from '@storybook/react-vite';
import { OutcomeNote } from './OutcomeNote';

const meta = {
  title: 'shared/OutcomeNote',
  component: OutcomeNote,
  tags: ['autodocs'],
  args: { outcome: { tone: 'alert', text: 'Could not save. Try again.' } },
} satisfies Meta<typeof OutcomeNote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Alert: Story = {};

export const Status: Story = {
  args: { outcome: { tone: 'status', text: 'Saved' }, durationMs: 600_000 },
};
