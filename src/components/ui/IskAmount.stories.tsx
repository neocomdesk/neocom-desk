import type { Meta, StoryObj } from '@storybook/react-vite';
import { IskAmount } from './IskAmount';

const meta = {
  title: 'ui/IskAmount',
  component: IskAmount,
  tags: ['autodocs'],
  args: { value: 1_234_567_890.12 },
} satisfies Meta<typeof IskAmount>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Shortened, with the exact figure on hover, focus or tap. */
export const Compact: Story = {};

/** @summary `note`: a second tooltip line saying where the figure comes from. */
export const WithNote: Story = { args: { note: 'At Jita sell prices' } };

/** @summary A loss, toned by the caller. */
export const Negative: Story = { args: { value: -48_200_000, className: 'text-isk-neg' } };
