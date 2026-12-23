import type { Meta, StoryObj } from '@storybook/react-vite';
import { LogoMark } from './LogoMark';

const meta = {
  title: 'ui/LogoMark',
  component: LogoMark,
  tags: ['autodocs'],
} satisfies Meta<typeof LogoMark>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Header size. */
export const Small: Story = { args: { className: 'size-8' } };

/** @summary Sign-in page size. */
export const Large: Story = { args: { className: 'size-24' } };
