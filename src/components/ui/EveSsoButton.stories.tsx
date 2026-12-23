import type { Meta, StoryObj } from '@storybook/react-vite';
import { EveSsoButton } from './EveSsoButton';

const meta = {
  title: 'ui/EveSsoButton',
  component: EveSsoButton,
  tags: ['autodocs'],
  args: { size: 'large', label: 'Log in with EVE Online', pending: false, onClick: () => {} },
} satisfies Meta<typeof EveSsoButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary `large`: the sign-in page. */
export const Large: Story = {};

/** @summary `small`: inside a panel or banner. */
export const Small: Story = { args: { size: 'small' } };

/** @summary `pending`: the EVE page is opening; a second click does nothing. */
export const Pending: Story = { args: { pending: true } };
