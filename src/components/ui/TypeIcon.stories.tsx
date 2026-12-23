import type { Meta, StoryObj } from '@storybook/react-vite';
import { TypeIcon } from './TypeIcon';

const meta = {
  title: 'ui/TypeIcon',
  component: TypeIcon,
  tags: ['autodocs'],
  args: { typeId: 34, size: 64, width: 32, height: 32 },
} satisfies Meta<typeof TypeIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary An item (Tritanium). */
export const Item: Story = {};

/** @summary A blueprint: the item picture is missing, so the blueprint picture loads instead. */
export const Blueprint: Story = { args: { typeId: 691 } };

/** @summary No picture exists: a container glyph keeps the space. */
export const Missing: Story = { args: { typeId: 999_999_999 } };
