import type { Meta, StoryObj } from '@storybook/react-vite';
import { ExternalLink } from './ExternalLink';

const meta = {
  title: 'ui/ExternalLink',
  component: ExternalLink,
  tags: ['autodocs'],
  args: { href: 'https://zkillboard.com/', children: 'zKillboard' },
} satisfies Meta<typeof ExternalLink>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary `inline`: a link in running text. */
export const Inline: Story = {};

/** @summary `quiet`: text-coloured until hovered, for a list of links. */
export const Quiet: Story = { args: { variant: 'quiet' } };

/** @summary `mark="text"`: no glyph, but screen readers still hear that it opens a new tab. */
export const WithoutGlyph: Story = { args: { mark: 'text' } };
