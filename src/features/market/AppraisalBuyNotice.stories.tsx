import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppraisalBuyNotice } from './AppraisalBuyNotice';

const meta = {
  title: 'market/AppraisalBuyNotice',
  component: AppraisalBuyNotice,
  args: {
    state: 'ready',
    estimate: { types: 14, total: 82_400_000, unpriced: 0 },
    unresolved: 0,
    unavailable: [],
    onRetry: () => {},
    onFullList: () => {},
  },
} satisfies Meta<typeof AppraisalBuyNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Partial: Story = {
  args: {
    estimate: { types: 14, total: 61_200_000, unpriced: 2 },
    unresolved: 1,
    unavailable: ['Mira Voskane'],
  },
};

export const ReadingAssets: Story = { args: { state: 'ownedLoading' } };

export const AssetsFailed: Story = { args: { state: 'ownedFailed' } };

export const Stale: Story = { args: { state: 'stale' } };

export const NoAssetsPermission: Story = {
  args: {
    state: 'noAssets',
    grantNote: (
      <p className="text-xs text-text-dim">Mira Voskane has not shared assets with this app.</p>
    ),
  },
};
