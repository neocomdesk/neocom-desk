import type { Meta, StoryObj } from '@storybook/react-vite';
import { DEFAULT_APPRAISAL_OWNED_PREF } from './appraisalOwnedPref';
import { AppraisalFittingsCard } from './AppraisalFittingsCard';
import { AppraisalLoadMenu } from './AppraisalLoadMenu';
import type { FitPickRow, FitShoppingList } from './useFitShoppingList';

const row = (id: string, name: string, hull: string, count: number): FitPickRow => ({
  id,
  name,
  hull,
  count,
  countText: String(count),
  invalid: false,
  missing: false,
});

const list = (over: Partial<FitShoppingList> = {}): FitShoppingList => ({
  ready: true,
  library: [],
  rows: [],
  hulls: 0,
  fits: 0,
  text: '',
  resolving: false,
  problem: null,
  blocked: false,
  retry: () => {},
  add: () => {},
  setCount: () => {},
  remove: () => {},
  clear: () => {},
  ...over,
});

const meta = {
  title: 'market/AppraisalFittingsCard',
  component: AppraisalFittingsCard,
  args: {
    actions: (
      <AppraisalLoadMenu
        source="fittings"
        recent={[{ text: 'Caracal', savedAt: 0 }]}
        fittings={[]}
        openedAt={0}
        onPickRecent={() => {}}
        onClearRecent={() => {}}
        onPickFitting={() => {}}
      />
    ),
    basis: {
      characterId: 1,
      percentText: '100',
      onPercentChange: () => {},
      minusOwned: false,
      ownedControlsRequested: true,
      ownedFailed: false,
      lacksAssets: false,
      ownedPref: DEFAULT_APPRAISAL_OWNED_PREF,
      setOwnedPref: async () => {},
      ownedSelection: 'all',
      ownedSystems: [],
      ownedReady: false,
    },
    list: list(),
    loading: false,
    current: false,
    onAppraise: () => {},
    onClear: () => {},
    unmatchedNote: null,
  },
  decorators: [
    (Story) => (
      <div className="max-w-72 p-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AppraisalFittingsCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NothingPicked: Story = {};

export const Populated: Story = {
  args: {
    list: list({
      rows: [
        row('a', 'Shield DPS', 'Caracal', 2),
        row('b', 'Logistics with a very long name that has to wrap', 'Osprey', 3),
      ],
      hulls: 5,
      fits: 2,
      text: 'Caracal\t2',
    }),
  },
};

export const DeletedAndInvalid: Story = {
  args: {
    list: list({
      rows: [
        { ...row('a', 'Shield DPS', 'Caracal', 2), countText: '-1', invalid: true },
        { ...row('b', 'Logistics', 'Osprey', 3), hull: null, missing: true },
      ],
      blocked: true,
    }),
  },
};
