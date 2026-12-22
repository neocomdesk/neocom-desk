import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppraisalLoadMenu } from './AppraisalLoadMenu';

const fitting = (id: string, name: string, hull: string, shipClass: string) => ({
  id,
  name,
  hull,
  shipClass,
  source: 'saved' as const,
  record: { id, characterId: 1, name, code: '', updatedAt: 0 },
});

const meta = {
  title: 'market/AppraisalLoadMenu',
  component: AppraisalLoadMenu,
  args: {
    source: 'paste',
    recent: [{ text: 'Tritanium 5\nPyerite 2\nMexallon 1', savedAt: 0 }],
    fittings: [
      fitting('a', 'Ice mining', 'Hulk', 'Exhumer'),
      fitting('b', 'Shield DPS', 'Caracal', 'Cruiser'),
    ],
    openedAt: 3_600_000,
    onPickRecent: () => {},
    onClearRecent: () => {},
    onPickFitting: () => {},
  },
} satisfies Meta<typeof AppraisalLoadMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRecentAndFittings: Story = {};

export const FittingsFirst: Story = { args: { source: 'fittings' } };
