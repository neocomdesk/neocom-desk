import type { Meta, StoryObj } from '@storybook/react-vite';
import { StandingIcon } from './StandingIcon';

const meta = {
  title: 'ui/StandingIcon',
  component: StandingIcon,
  tags: ['autodocs'],
  args: { value: 0 },
} satisfies Meta<typeof StandingIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary +10. */
export const Excellent: Story = { args: { value: 10 } };

/** @summary +5. */
export const Good: Story = { args: { value: 5 } };

/** @summary 0. */
export const Neutral: Story = {};

/** @summary -5. */
export const Bad: Story = { args: { value: -5 } };

/** @summary -10. */
export const Terrible: Story = { args: { value: -10 } };
