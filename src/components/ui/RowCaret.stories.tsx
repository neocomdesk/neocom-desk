import type { Meta, StoryObj } from '@storybook/react-vite';
import { RowCaret } from './RowCaret';

const meta = {
  title: 'ui/RowCaret',
  component: RowCaret,
  tags: ['autodocs'],
  render: () => (
    <a
      href="#jita"
      className="group flex w-72 items-center justify-between border border-line bg-panel px-2.5 py-2"
    >
      Jita
      <RowCaret />
    </a>
  ),
} satisfies Meta<typeof RowCaret>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary At the end of a row that goes to another page (§6c). */
export const InRow: Story = {};
