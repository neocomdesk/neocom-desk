import type { Meta, StoryObj } from '@storybook/react-vite';
import type { TripPlan } from '@/engine/market/haulingPlan';
import {
  HaulingFillList,
  HaulingTripSummary,
  type HaulingFillItem,
  type HaulingFillListProps,
} from './HaulingTripRail';

const PLAN: TripPlan = {
  lines: [],
  totals: { volumeM3: 837, cost: 24_789_423_482, profit: 3_661_893_079, items: 120 },
  binding: 'slots',
  holds: [{ kind: 'general', capacityM3: 64_500, usedM3: 837 }],
};

const noop = () => undefined;

const FOUND: HaulingFillItem[] = [
  {
    typeId: 2048,
    name: 'Damage Control II',
    categoryName: 'Module',
    quantity: 400,
    volumeM3: 2_000,
    cost: 212_000_000,
    profit: 31_400_000,
  },
  {
    typeId: 2488,
    name: 'Warrior II',
    categoryName: 'Drone',
    quantity: 900,
    volumeM3: 4_500,
    cost: 486_000_000,
    profit: 22_800_000,
  },
];

function Rail({
  plannedFree,
  onFindInstant,
  fill,
}: {
  plannedFree: number;
  onFindInstant?: () => void;
  fill?: Partial<HaulingFillListProps>;
}) {
  return (
    <div className="flex w-[380px] max-w-full flex-col gap-3 p-3">
      <HaulingTripSummary
        plan={PLAN}
        cargoSet
        laneLabel="Jita to Amarr"
        fromSystemId={null}
        toSystemId={null}
        cargoControl={null}
        cargoValueAfterFill={null}
        freeM3={63_663}
        orderSlots={{ free: plannedFree, total: 125 }}
        actualFreeSlots={120}
        onSlotLimit={noop}
      />
      <HaulingFillList
        freeM3={63_663}
        status="idle"
        batch={0}
        runningFreeM3={null}
        reason={null}
        underMaxPrice={false}
        leftM3={63_663}
        canFindMore={false}
        added={null}
        items={[]}
        ticked={new Set()}
        onToggle={noop}
        onFind={noop}
        onFindInstant={onFindInstant}
        onMore={noop}
        onStop={noop}
        onAdd={noop}
        tickedTotals={{ count: 0, volumeM3: 0, cost: 0, profit: 0 }}
        holdAfter={null}
        {...fill}
      />
    </div>
  );
}

const meta = {
  title: 'market/HaulingTripRail',
  component: Rail,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Rail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SlotsAreTheLimit: Story = {
  args: { plannedFree: 120, onFindInstant: noop },
};

export const PlanningForMoreSlots: Story = {
  args: { plannedFree: 160, onFindInstant: noop },
};

export const FillResults: Story = {
  args: {
    plannedFree: 120,
    onFindInstant: noop,
    fill: {
      status: 'ready',
      batch: 1,
      reason: 'nothing-left',
      leftM3: 57_163,
      items: FOUND,
      ticked: new Set([2048]),
      tickedTotals: { count: 1, volumeM3: 2_000, cost: 212_000_000, profit: 31_400_000 },
      holdAfter: { usedM3: 2_837, capacityM3: 64_500, freeM3: 61_663 },
    },
  },
};

export const FillError: Story = {
  args: { plannedFree: 120, onFindInstant: noop, fill: { status: 'error' } },
};
