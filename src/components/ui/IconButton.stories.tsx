import type { Meta, StoryObj } from '@storybook/react-vite';
import { IconButton } from './IconButton';
import * as Icon from './icons';

const meta = {
  title: 'ui/IconButton',
  component: IconButton,
  tags: ['autodocs'],
  args: { icon: <Icon.Refresh />, label: 'Refresh' },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary The default: boxed, 36px. */
export const Ghost: Story = {};

/** @summary `plain`: no box until hovered, for a control inside a dense row. */
export const Plain: Story = { args: { variant: 'plain' } };

/** @summary `sm`: 28px with a mouse, still 36px on touch. */
export const Small: Story = { args: { size: 'sm' } };

/** @summary A toggle that is on (`aria-pressed`): the accent tint. */
export const Pressed: Story = {
  args: { icon: <Icon.Filter />, label: 'Unread only', pressed: true },
};

/** @summary `danger`: a destructive action. */
export const Danger: Story = {
  args: { icon: <Icon.Close />, label: 'Remove', tone: 'danger' },
};

/** @summary `busy`: dimmed and unclickable while its work runs, but still focusable. */
export const Busy: Story = { args: { busy: true } };

/** @summary `visibleLabel`: text beside the icon from `md` up; the icon alone on a phone. */
export const WithVisibleLabel: Story = { args: { visibleLabel: 'Refresh' } };

/** @summary Disabled (§6c States). */
export const Disabled: Story = { args: { disabled: true } };
