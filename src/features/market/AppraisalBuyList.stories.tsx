import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppraisalBuyList } from './AppraisalBuyList';

const meta = {
  title: 'market/AppraisalBuyList',
  component: AppraisalBuyList,
  args: {
    state: 'ready',
    estimate: { types: 14, total: 82_400_000, unpriced: 0 },
    hulls: 5,
    fits: 2,
    basis: 'Sell orders · Jita · 100% · minus owned: Jita',
    unresolved: 0,
    unavailable: [],
    copying: false,
    onCopy: () => Promise.resolve(true),
    onRetry: () => {},
    onFullList: () => {},
  },
} satisfies Meta<typeof AppraisalBuyList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Populated: Story = {};

export const Partial: Story = {
  args: {
    estimate: { types: 14, total: 61_200_000, unpriced: 2 },
    unresolved: 1,
    unavailable: ['Mira Voskane'],
  },
};

export const FullyCovered: Story = { args: { estimate: { types: 0, total: 0, unpriced: 0 } } };

export const ReadingAssets: Story = { args: { state: 'ownedLoading' } };

export const AssetsFailed: Story = { args: { state: 'ownedFailed' } };

export const Stale: Story = { args: { state: 'stale' } };
