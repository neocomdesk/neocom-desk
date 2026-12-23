import type { Meta, StoryObj } from '@storybook/react-vite';
import { CharacterAvatar } from './CharacterAvatar';

const meta = {
  title: 'ui/CharacterAvatar',
  component: CharacterAvatar,
  tags: ['autodocs'],
  args: { characterId: 1 },
} satisfies Meta<typeof CharacterAvatar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary `md`, 32px: the size beside a name in a list. */
export const Medium: Story = {};

/** @summary `sm`, 28px: a dense row or a stack of pilots. */
export const Small: Story = { args: { size: 'sm' } };

/** @summary `lg`, 64px: a detail view. */
export const Large: Story = { args: { size: 'lg' } };

/** @summary `selected`: the accent border of the picked Character. */
export const Selected: Story = { args: { selected: true } };

/** @summary `alt`: names the pilot where no text beside it does. */
export const Named: Story = { args: { alt: 'Test Pilot' } };
