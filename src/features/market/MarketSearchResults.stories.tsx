import type { Meta, StoryObj } from '@storybook/react-vite';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';
import { MarketSearchResults } from './MarketSearchResults';
import { searchMarket } from './marketSearch';

const GROUPS: MarketGroupNode[] = [
  { id: 4, name: 'Ships', parentId: null, hasTypes: false },
  { id: 1376, name: 'Standard Battleships', parentId: 4, hasTypes: false },
  { id: 80, name: 'Caldari', parentId: 1376, hasTypes: true },
  { id: 2, name: 'Blueprints & Reactions', parentId: null, hasTypes: true },
  { id: 1954, name: 'Ship SKINs', parentId: null, hasTypes: true },
];
const TYPES: MarketTypeEntry[] = [
  { typeId: 638, name: 'Raven', marketGroupId: 80, volume: 486_000 },
  { typeId: 17636, name: 'Raven Navy Issue', marketGroupId: 80, volume: 486_000 },
  { typeId: 688, name: 'Raven Blueprint', marketGroupId: 2, volume: 0.01 },
  { typeId: 34728, name: 'Raven Wiyrkomi SKIN', marketGroupId: 1954, volume: 0.01 },
];
const groupsById = new Map(GROUPS.map((group) => [group.id, group]));

const meta = {
  title: 'market/MarketSearchResults',
  component: MarketSearchResults,
  args: {
    result: searchMarket(TYPES, groupsById, 'raven')!,
    groupsById,
    onSelect: () => {},
    selectedTypeId: null,
    noOrders: { regionName: 'The Forge', hasOrders: (typeId) => typeId !== 34728 },
  },
  decorators: [
    (Story) => (
      <div className="w-80 bg-panel p-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MarketSearchResults>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ranked: Story = {};

export const SimilarNames: Story = {
  args: { result: searchMarket(TYPES, groupsById, 'ravne')!, selectedTypeId: 638 },
};
