import { useMemo, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { buildAppraisal, type AppraisalItem } from '@/engine/market/appraisal';
import type { MinListGain } from '@/engine/market/appraisalSellGroups';
import { ZERO_STANDINGS } from '@/engine/market/standings';
import { TRADE_HUBS } from '@/market/hubs';
import type { AppraisalOutcome } from './appraisalData';
import { AppraisalSellPlan } from './AppraisalSellPlan';
import { useAppraisalCopyLists } from './useAppraisalCopyLists';

const MINERALS = {
  34: { name: 'Tritanium', buy: 4, sell: 4.4 },
  35: { name: 'Pyerite', buy: 11, sell: 13 },
  36: { name: 'Mexallon', buy: 70, sell: 84 },
} as const;

const ore = (
  typeId: number,
  name: string,
  quantity: number,
  buy: number,
  mineral: keyof typeof MINERALS,
  perPortion: number
) => {
  const units = Math.floor(quantity / 100) * perPortion;
  return {
    typeId,
    name,
    quantity,
    buy,
    sell: buy * 1.4,
    refine: {
      valueAtFullPrice: units * MINERALS[mineral].buy,
      pricedAll: true,
      unitsLeftOver: 0,
      sellValueAtFullPrice: units * MINERALS[mineral].sell,
      sellPricedAll: true,
      detail: {
        portionSize: 100,
        materials: [{ typeId: mineral, quantity: perPortion }],
        efficiency: 1,
        materialPrices: { [mineral]: MINERALS[mineral].buy },
        materialSellPrices: { [mineral]: MINERALS[mineral].sell },
      },
    },
  };
};

const MINERAL_NAMES = new Map(
  Object.entries(MINERALS).map(([typeId, { name }]) => [Number(typeId), name])
);

const ITEMS: AppraisalItem[] = [
  ore(1230, 'Veldspar', 48_000, 10, 34, 700),
  ore(1228, 'Scordite', 31_200, 14, 35, 450),
  ore(1224, 'Pyroxeres', 6_100, 12, 36, 24),
  { typeId: 2048, name: 'Damage Control II', quantity: 2, buy: 980_000, sell: 1_005_000 },
  { typeId: 380, name: 'Large Shield Extender II', quantity: 3, buy: 2_400_000, sell: 3_400_000 },
  {
    typeId: 22291,
    name: 'Ballistic Control System II',
    quantity: 4,
    buy: 1_650_000,
    sell: 2_460_000,
  },
  {
    typeId: 2281,
    name: 'Adaptive Invulnerability Field II',
    quantity: 4,
    buy: 1_480_000,
    sell: 2_220_000,
  },
  { typeId: 23527, name: 'Drone Damage Amplifier II', quantity: 5, buy: 950_000, sell: 1_440_000 },
  { typeId: 519, name: 'Gyrostabilizer II', quantity: 5, buy: 1_100_000, sell: 1_600_000 },
  { typeId: 2410, name: 'Heavy Missile Launcher II', quantity: 6, buy: 760_000, sell: 1_110_000 },
  { typeId: 28668, name: 'Nanite Repair Paste', quantity: 300, buy: 11_000, sell: 11_100 },
  { typeId: 25598, name: 'Charred Micro Circuit', quantity: 42, buy: 55_000, sell: 55_500 },
  { typeId: 21922, name: 'Republic Fleet EMP M', quantity: 12_000, buy: 900, sell: 1_300 },
  { typeId: 25607, name: 'Intact Armor Plates', quantity: 30, buy: 170_000, sell: 260_000 },
  {
    typeId: 12058,
    name: 'Medium Capacitor Booster II',
    quantity: 4,
    buy: 700_000,
    sell: 1_050_000,
  },
];

const SOLD_PER_DAY: Record<number, number> = { 21922: 480, 25607: 2 };
const sales = (typeId: number) => ({
  perDay: SOLD_PER_DAY[typeId] ?? 5_000,
  daysWithTrades: 30,
  days: 30,
});
const ORDER_SLOTS = { limit: 65, open: 59, free: 6 };

const RESULT: AppraisalOutcome = {
  appraisal: buildAppraisal(ITEMS, 100),
  unmatched: [],
  implantBonusPct: 0,
  refinesOreOrIce: true,
  accountingLevel: 4,
  brokerRelationsLevel: 4,
  pricesUnreachable: false,
};

const copy = (typeId: number, name: string, contractEach: number): AppraisalItem => ({
  typeId,
  name,
  quantity: 1,
  buy: null,
  sell: null,
  contractOnly: true,
  contractEach,
});

const WITH_BLUEPRINTS: AppraisalOutcome = {
  ...RESULT,
  appraisal: buildAppraisal(
    [
      ...ITEMS,
      copy(45486, 'Pacifier Blueprint', 500_000_000),
      copy(17719, 'Phantasm Blueprint', 11_000_000),
      { typeId: 35, name: 'Pyerite', quantity: 250_000, buy: 11, sell: 12 },
      { typeId: 3814, name: 'Reports', quantity: 40, buy: 1_000, sell: 1_100 },
    ],
    100
  ),
};

const blueprints = (typeId: number) =>
  typeId === 45486
    ? {
        product: {
          typeId: 44993,
          name: 'Pacifier',
          quantity: 1,
          buy: 443_800_000,
          sell: 624_600_000,
          recentSale: 605_000_000,
        },
        jobFee: 4_200_000,
        materials: [
          { typeId: 35, name: 'Pyerite', quantity: 9_000, sell: 12 },
          { typeId: 11399, name: 'Morphite', quantity: 30, sell: 18_000 },
          { typeId: 11532, name: 'Fusion Reactor Unit', quantity: 3, sell: 100_000 },
        ],
      }
    : null;

const TURN_IN = {
  offerFor: (typeId: number) =>
    typeId === 3814
      ? {
          objectiveId: 'objective',
          campaignId: 'campaign',
          typeId,
          iskPerItem: 90_000,
          iskPerInterval: 90_000,
          iskInterval: 1,
          lpPerItem: 0,
          lpPerBlock: 0,
          lpBlockSize: null,
          lpCorporationId: null,
          lpValue: null,
          lpIskPerItem: null,
          totalPerItem: 90_000,
          traderTypeId: 1,
          traderName: 'Item Trader',
          systemId: null,
          objectiveTitle: 'Deliver reports',
          campaignTitle: 'Military Campaign',
          factionId: null,
          systemName: 'Amarr',
          lpValueSource: null,
          progress: 0,
          targetProgress: 1_000,
          filled: 0,
          remaining: 1_000,
          maxPerParticipant: null,
        }
      : null,
};

function Harness({
  clearOut: initialClearOut = false,
  withBlueprints = false,
}: {
  clearOut?: boolean;
  withBlueprints?: boolean;
}) {
  const result = withBlueprints ? WITH_BLUEPRINTS : RESULT;
  const [minGain, setMinGain] = useState<MinListGain>({ unit: 'isk', value: 0 });
  const [slotsOverride, setSlotsOverride] = useState<number | null>(null);
  const [clearOut, setClearOut] = useState(initialClearOut);
  const freeSlots = slotsOverride ?? ORDER_SLOTS.free;
  const settings = useMemo(
    () => ({ freeSlots, minGain, clearOut, sales, blueprints }),
    [freeSlots, minGain, clearOut]
  );
  const { copyLists, handleCopy } = useAppraisalCopyLists({
    result,
    owned: null,
    mineralNames: MINERAL_NAMES,
    standing: ZERO_STANDINGS,
    pricePercent: 100,
    settleLive: async () => result,
    settings,
    turnIn: withBlueprints ? TURN_IN : null,
  });
  return (
    <AppraisalSellPlan
      open
      onClose={() => {}}
      copyLists={copyLists}
      onCopy={handleCopy}
      settings={{
        hub: TRADE_HUBS[0]!,
        onHubPicked: () => {},
        minGain,
        onMinGainChange: setMinGain,
        freeSlots,
        slotsOverride,
        orderSlots: ORDER_SLOTS,
        onFreeSlotsChange: setSlotsOverride,
      }}
      clearOut={clearOut}
      onClearOutChange={setClearOut}
      sales={sales}
      mineralNames={MINERAL_NAMES}
      buildSite={{ facility: 'NPC Station', system: 'Jita' }}
    />
  );
}

const meta = {
  title: 'market/AppraisalSellPlan',
  component: Harness,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {};

export const Phone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};

export const SellEverythingNow: Story = {
  args: { clearOut: true },
};

export const Blueprints: Story = {
  args: { withBlueprints: true },
};
