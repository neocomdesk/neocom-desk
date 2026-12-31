import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  DataTable,
  Modal,
  SegmentedControl,
  StatChip,
  StatChips,
  type DataTableColumn,
} from '@/components/ui';
import { Checkbox } from '@/components/ui/Checkbox';
import { Pill } from '@/components/ui/Pill';
import { OreName } from '@/features/industry/mineralSourcing/OreName';
import { OreOutputs } from '@/features/industry/mineralSourcing/OreOutputs';
import { TradeHubSelect } from '@/features/loyalty/TradeHubSelect';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { useIsPhone } from '@/lib/useIsPhone';
import type { TradeHub } from '@/market/hubs';

const NAMES: Record<number, string> = {
  34: 'Tritanium',
  35: 'Pyerite',
  36: 'Mexallon',
  17888: 'Nitrogen Isotopes',
  62516: 'Compressed Veldspar',
  62524: 'Compressed Pyroxeres',
  62528: 'Compressed Plagioclase',
  28444: 'Compressed White Glaze',
};
const name = (typeId: number) => NAMES[typeId] ?? `#${typeId}`;

interface Supply {
  typeId: number;
  need: number;
  have: number;
  fromOre: number;
  toBuy: number;
  spare: number;
}

interface OwnOre {
  typeId: number;
  use: number;
  owned: number;
  outputs: Record<number, number>;
  sellsFor: number;
  soldGain: number;
  where: string;
}

interface Buy {
  typeId: number;
  units: number;
  cost: number;
  direct: boolean;
  outputs: Record<number, number>;
}

const SUPPLY: Supply[] = [
  { typeId: 34, need: 2_400_000, have: 400_000, fromOre: 1_100_000, toBuy: 900_000, spare: 10_000 },
  { typeId: 35, need: 600_000, have: 600_000, fromOre: 0, toBuy: 0, spare: 0 },
  { typeId: 36, need: 150_000, have: 0, fromOre: 60_000, toBuy: 90_000, spare: 0 },
  { typeId: 17888, need: 12_000, have: 0, fromOre: 8_000, toBuy: 4_000, spare: 120 },
];

const OWN_ORE: OwnOre[] = [
  {
    typeId: 62516,
    use: 390_000,
    owned: 520_000,
    outputs: { 34: 1_100_000 },
    sellsFor: 3_900_000,
    soldGain: 0,
    where: 'Jita IV - Moon 4',
  },
  {
    typeId: 62524,
    use: 40_000,
    owned: 40_000,
    outputs: { 36: 60_000 },
    sellsFor: 4_800_000,
    soldGain: 1_200_000,
    where: 'Jita IV - Moon 4',
  },
  {
    typeId: 28444,
    use: 28,
    owned: 28,
    outputs: { 17888: 8_120 },
    sellsFor: 4_200_000,
    soldGain: 0,
    where: 'Perimeter - Tranquility',
  },
];

const ISOTOPES_DIRECT: Buy = {
  typeId: 17888,
  units: 4_000,
  cost: 2_400_000,
  direct: true,
  outputs: {},
};

const BUY: Record<BuyAs, Buy[]> = {
  ore: [
    {
      typeId: 62528,
      units: 360_000,
      cost: 7_100_000,
      direct: false,
      outputs: { 34: 910_000, 36: 90_000 },
    },
    ISOTOPES_DIRECT,
  ],
  direct: [
    { typeId: 34, units: 900_000, cost: 3_600_000, direct: true, outputs: {} },
    { typeId: 36, units: 90_000, cost: 5_400_000, direct: true, outputs: {} },
    ISOTOPES_DIRECT,
  ],
};

type BuyAs = 'ore' | 'direct';

const spendOf = (rows: readonly Buy[]) => rows.reduce((sum, row) => sum + row.cost, 0);
const amount = (value: number) => (value > 0 ? formatCount(value) : '—');
const NUMERIC = 'whitespace-nowrap tabular-nums';

function ToBuy({ value }: { value: number }) {
  return value > 0 ? (
    <span className="font-semibold">{formatCount(value)}</span>
  ) : (
    <span className="text-success">Covered</span>
  );
}

function supplyColumns(isPhone: boolean): DataTableColumn<Supply>[] {
  const material: DataTableColumn<Supply> = {
    id: 'material',
    header: 'Material',
    primary: true,
    render: (r) => <OreName typeId={r.typeId} name={name(r.typeId)} />,
  };
  const toBuy: DataTableColumn<Supply> = {
    id: 'toBuy',
    header: 'To buy',
    align: 'right',
    stackEdge: 'end',
    className: NUMERIC,
    render: (r) => <ToBuy value={r.toBuy} />,
  };
  if (isPhone) {
    return [
      material,
      toBuy,
      {
        id: 'meta',
        header: 'Yours',
        render: (r) =>
          `Need ${formatCount(r.need)} · Have ${amount(r.have)} · Ore ${amount(r.fromOre)}`,
      },
    ];
  }
  const figure = (id: 'need' | 'have' | 'fromOre', header: string): DataTableColumn<Supply> => ({
    id,
    header,
    align: 'right',
    className: NUMERIC,
    render: (r) => amount(r[id]),
  });
  return [
    material,
    figure('need', 'Need'),
    figure('have', 'Have'),
    figure('fromOre', 'From your ore'),
    toBuy,
    {
      id: 'spare',
      header: 'Spare',
      align: 'right',
      className: `${NUMERIC} text-text-dim`,
      render: (r) => (r.spare > 0 ? `+${formatCount(r.spare)}` : ''),
    },
  ];
}

function SoldMark({ gain }: { gain: number }) {
  return gain > 0 ? <Pill tone="warning">Worth {formatIsk(gain)} more sold</Pill> : null;
}

function oreColumns(isPhone: boolean): DataTableColumn<OwnOre>[] {
  const item: DataTableColumn<OwnOre> = {
    id: 'item',
    header: 'Item',
    primary: true,
    render: (o) => (
      <span className="inline-flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-6 items-center gap-2 pointer-coarse:min-h-11">
          <Checkbox checked onChange={() => {}} />
          <OreName typeId={o.typeId} name={name(o.typeId)} />
        </label>
        <SoldMark gain={o.soldGain} />
      </span>
    ),
  };
  const use: DataTableColumn<OwnOre> = {
    id: 'use',
    header: 'Reprocess',
    align: 'right',
    stackEdge: 'end',
    className: NUMERIC,
    render: (o) => `${formatCount(o.use)} of ${formatCount(o.owned)}`,
  };
  if (isPhone) {
    return [
      item,
      use,
      {
        id: 'meta',
        header: 'Where',
        render: (o) => `Sells ${formatIsk(o.sellsFor)} · ${o.where}`,
      },
    ];
  }
  return [
    item,
    use,
    { id: 'gives', header: 'Gives', render: (o) => <OreOutputs outputs={o.outputs} name={name} /> },
    {
      id: 'sells',
      header: 'Sells for',
      align: 'right',
      className: NUMERIC,
      render: (o) => formatIsk(o.sellsFor),
    },
    { id: 'where', header: 'Where', className: 'text-text-dim', render: (o) => o.where },
  ];
}

function buyColumns(isPhone: boolean): DataTableColumn<Buy>[] {
  const item: DataTableColumn<Buy> = {
    id: 'item',
    header: 'Item',
    primary: true,
    render: (r) => (
      <span className="inline-flex items-center gap-2">
        <OreName typeId={r.typeId} name={name(r.typeId)} />
        {r.direct && <Pill>Direct</Pill>}
      </span>
    ),
  };
  const cost: DataTableColumn<Buy> = {
    id: 'cost',
    header: 'ISK',
    align: 'right',
    stackEdge: 'end',
    className: NUMERIC,
    render: (r) => formatIsk(r.cost),
  };
  const units: DataTableColumn<Buy> = {
    id: 'units',
    header: 'Units',
    align: 'right',
    className: NUMERIC,
    render: (r) => (isPhone ? `${formatCount(r.units)} units` : formatCount(r.units)),
  };
  if (isPhone) return [item, cost, units];
  return [
    item,
    units,
    cost,
    { id: 'gives', header: 'Gives', render: (r) => <OreOutputs outputs={r.outputs} name={name} /> },
  ];
}

function Block({
  title,
  controls,
  children,
}: {
  title: string;
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2 border-t border-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="font-semibold">{title}</h3>
        <div className="flex flex-wrap items-center gap-2">{controls}</div>
      </div>
      {children}
    </section>
  );
}

function SourceMinerals() {
  const isPhone = useIsPhone();
  const [buyAs, setBuyAs] = useState<BuyAs>('ore');
  const [hubId, setHubId] = useState<TradeHub['id']>('jita');
  const rows = BUY[buyAs];
  const saving = spendOf(BUY.direct) - spendOf(BUY.ore);

  return (
    <Modal
      open
      onClose={() => {}}
      placement={isPhone ? 'sheet-full' : 'wide'}
      title="Source minerals and ice"
      footer={
        <div className="flex justify-end">
          <Button>Add to Have</Button>
        </div>
      }
    >
      <div className="text-sm">
        <div className="pb-3">
          <StatChips>
            <StatChip emphasis label="To spend" value={`${formatIsk(spendOf(rows))} ISK`} />
            {buyAs === 'ore' && (
              <StatChip label="Saves vs direct" value={`${formatIsk(saving)} ISK`} />
            )}
            <StatChip label="To haul" value={buyAs === 'ore' ? '1,820 m³' : '9,950 m³'} />
          </StatChips>
        </div>

        <Block title="1 · What you can supply">
          <DataTable
            columns={supplyColumns(isPhone)}
            rows={SUPPLY}
            rowKey={(r) => r.typeId}
            label="What you can supply"
            stackLayout="dense"
          />
        </Block>

        <Block title="2 · Reprocess yours" controls={<Button size="sm">Copy list</Button>}>
          <DataTable
            columns={oreColumns(isPhone)}
            rows={OWN_ORE}
            rowKey={(o) => o.typeId}
            label="Reprocess yours"
            stackLayout="dense"
          />
        </Block>

        <Block
          title="3 · Buy"
          controls={
            <>
              <TradeHubSelect value={hubId} onValueChange={setHubId} />
              <SegmentedControl<BuyAs>
                label="Buy as"
                value={buyAs}
                onChange={setBuyAs}
                options={[
                  { value: 'ore', label: `Compressed · ${formatIsk(spendOf(BUY.ore))}` },
                  { value: 'direct', label: `Direct · ${formatIsk(spendOf(BUY.direct))}` },
                ]}
              />
              <Button size="sm" variant="primary">
                Copy list
              </Button>
            </>
          }
        >
          <DataTable
            columns={buyColumns(isPhone)}
            rows={rows}
            rowKey={(r) => r.typeId}
            label="Buy"
            stackLayout="dense"
          />
        </Block>
      </div>
    </Modal>
  );
}

const meta = {
  title: 'mockups/SourceMinerals',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
  render: () => <SourceMinerals />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Proposed: Story = {};

export const ProposedPhone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
