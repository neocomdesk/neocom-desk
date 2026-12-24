import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Button,
  DataTable,
  PageHeader,
  Panel,
  ProgressBar,
  Tabs,
  type DataTableColumn,
} from '@/components/ui';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { EmpireFaction } from '@/engine/empireFactions';
import { contestedQuarters, FW_COLORS } from '@/engine/starMap/layerScales';
import { regionLayout } from '@/engine/starMap/regionLayout';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { TEXT } from '@/features/travel/starMap/canvasKit';
import { defineLayer, type LayerData } from '@/features/travel/starMap/layers/types';
import { StarMap } from '@/features/travel/starMap/StarMap';
import { useStarMapModel } from '@/features/travel/starMap/useStarMapModel';
import { cx } from '@/lib/cx';
import { FW_ROWS, INSURGENCIES } from './factionWarfareFixtures';
import type { FwRow, InsurgencyRow, InsurgencySystem } from './factionWarfareTypes';
import { NewComponent } from './NewComponent';

const NAMES: Record<EmpireFaction, string> = {
  amarr: 'Amarr',
  minmatar: 'Minmatar',
  caldari: 'Caldari',
  gallente: 'Gallente',
};
const PIRATES = { guristas: 'Guristas', angel: 'Angel Cartel' } as const;
const ZONES = { front: 'Frontline', command: 'Command operations', rear: 'Rearguard' } as const;

type Sides = readonly [EmpireFaction, EmpireFaction];
type View = 'south' | 'north' | 'guristas' | 'angel';
const WARZONES: Record<'south' | 'north', Sides> = {
  south: ['amarr', 'minmatar'],
  north: ['caldari', 'gallente'],
};

const rowsOf = (sides: Sides) => FW_ROWS.filter((r) => sides.includes(r.faction));
const heldBy = (faction: EmpireFaction) => FW_ROWS.filter((r) => r.faction === faction).length;

function TugBar({ sides, className }: { sides: Sides; className?: string }) {
  return (
    <span aria-hidden className={cx('flex gap-0.5 overflow-hidden rounded-xs', className)}>
      {sides.map((f) => (
        <span key={f} style={{ background: FW_COLORS[f], flexGrow: heldBy(f) }} />
      ))}
    </span>
  );
}

function StatusCard({
  selected,
  onSelect,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cx(
        'min-w-0 space-y-2 rounded-xs border p-3 text-left',
        selected
          ? 'border-accent bg-accent/10 shadow-[inset_0_-2px_0_var(--color-accent)]'
          : 'border-line bg-panel/85 hover:bg-panel-2'
      )}
    >
      {children}
    </button>
  );
}

function WarzoneCard({
  sides,
  ...rest
}: {
  sides: Sides;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <StatusCard {...rest}>
      <span className="flex items-baseline justify-between gap-2">
        {sides.map((f, i) => (
          <span key={f} className={cx('min-w-0', i === 1 && 'text-right')}>
            <span className="block text-xs text-text-dim">{NAMES[f]}</span>
            <span className="text-2xl font-semibold tabular-nums">{heldBy(f)}</span>
          </span>
        ))}
      </span>
      <TugBar sides={sides} className="h-2" />
      <span className="block text-xs text-text-dim">Systems held</span>
    </StatusCard>
  );
}

function InsurgencyCard({
  row,
  ...rest
}: {
  row: InsurgencyRow;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <StatusCard {...rest}>
      <span className="block">
        <span className="block truncate text-xs text-text-dim">{PIRATES[row.pirate]}</span>
        <span className="text-2xl font-semibold tabular-nums">{row.corrupted}</span>
        <span className="text-xs text-text-dim"> of {row.corruptionNeeded}</span>
      </span>
      <ProgressBar
        label="Corrupted"
        decorative
        size="md"
        tone="danger"
        value={row.corrupted}
        max={row.corruptionNeeded}
      />
      <span className="block text-xs text-text-dim">Systems corrupted</span>
    </StatusCard>
  );
}

const HOT = 25;

function warzoneModel(
  model: StarMapModel,
  ids: ReadonlySet<number>,
  stretch: number,
  hotIds: ReadonlySet<number>
): StarMapModel {
  const members = model.systems.filter((s) => ids.has(s.id));
  const xs = members.map((s) => s.x);
  const ys = members.map((s) => s.y);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const labelRoom = members
    .filter((s) => hotIds.has(s.id))
    .map((s) => ({ x: s.x + span * 0.08, y: s.y }));
  const { points, size } = regionLayout([...members, ...labelRoom], 92);
  const placed: MapSystem[] = members.map((s, i) => ({
    ...s,
    x: points[i].x * stretch,
    y: points[i].y,
  }));
  const right = Math.max(...placed.map((s) => s.x));
  const systems: MapSystem[] = [
    ...placed,
    { ...placed[0], id: -1, name: '', x: right + 170, y: size / 2 },
  ];
  const byId = new Map(systems.map((s) => [s.id, s]));
  return {
    ...model,
    regionView: true,
    size: size * Math.max(1, stretch) + 170,
    systems,
    byId,
    indexOf: new Map(systems.map((s, i) => [s.id, i])),
    edges: model.edges.flatMap((e) => {
      const a = byId.get(e.a.id);
      const b = byId.get(e.b.id);
      return a && b ? [{ a, b, kind: 'inner' as const }] : [];
    }),
    neighbours: new Map(
      systems.map((s) => [s.id, (model.neighbours.get(s.id) ?? []).filter((id) => byId.has(id))])
    ),
    regions: [],
  };
}

const WAR_LAYER = defineLayer<FwRow>({
  id: 'warzone',
  order: 1,
  labelKey: 'travel.starMap.layer.factionWarfare',
  load: () => Promise.reject(new Error('mockup')),
  dot: (_s, v) => {
    if (!v) return { fill: null, r: 0 };
    const color = FW_COLORS[v.faction];
    const quarters = contestedQuarters(v.contested / 100);
    return quarters === 0
      ? { fill: color, r: 5 }
      : { fill: color, r: 5, ring: color, arc: quarters / 4 };
  },
  figure: (_s, v) =>
    v && v.contested >= HOT
      ? { text: `${Math.round(v.contested)}%`, color: FW_COLORS[v.faction] }
      : null,
  nameIds: (data) =>
    [...data.values].flatMap(([id, v]) => ((v as FwRow).contested >= HOT ? [id] : [])),
  legend: () => [],
});

function WarzoneMap({
  sides,
  className,
  stretch = 1.5,
}: {
  sides: Sides;
  className: string;
  stretch?: number;
}) {
  const load = useStarMapModel();
  const map = load.status === 'ready' ? load.data : null;
  const shown = useMemo(
    () =>
      map
        ? warzoneModel(
            map,
            new Set(rowsOf(sides).map((r) => r.id)),
            stretch,
            new Set(rowsOf(sides).flatMap((r) => (r.contested >= HOT ? [r.id] : [])))
          )
        : null,
    [map, sides, stretch]
  );
  const data = useMemo<LayerData<unknown>>(
    () => ({
      values: new Map(rowsOf(sides).map((r) => [r.id, r])),
      fetchedAt: null,
      status: 'ready',
    }),
    [sides]
  );
  const [selected, setSelected] = useState<number | null>(null);
  if (!shown) return <div className={className} />;
  return (
    <StarMap
      key={sides[0]}
      className={className}
      model={shown}
      layer={WAR_LAYER}
      data={data}
      selectedId={selected}
      onSelect={setSelected}
      hideMyLocation
    />
  );
}

function MapKey({ sides }: { sides: Sides }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-dim">
      {sides.map((f) => (
        <Holder key={f} faction={f} />
      ))}
      <span>Ring fills as a system nears capture</span>
    </span>
  );
}

function Holder({ faction }: { faction: EmpireFaction }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="size-2.5 rounded-full"
        style={{ background: FW_COLORS[faction] }}
      />
      {NAMES[faction]}
    </span>
  );
}

function SystemName({ name, security }: { name: string; security: number }) {
  return (
    <span className="inline-flex items-baseline gap-2">
      <span className="text-accent">{name}</span>
      <SecurityStatus security={security} className="text-xs" />
    </span>
  );
}

function Change({ value }: { value: number }) {
  if (Math.abs(value) < 0.5) return <span className="text-text-dim">0</span>;
  return (
    <span className="tabular-nums">
      {value > 0 ? '▲ ' : '▼ '}
      {Math.abs(value).toFixed(1)}
    </span>
  );
}

const CONTESTED: DataTableColumn<FwRow>[] = [
  {
    id: 'system',
    header: 'System',
    primary: true,
    render: (r) => <SystemName {...r} />,
    sortValue: (r) => r.name,
  },
  {
    id: 'held',
    header: 'Held by',
    render: (r) => <Holder faction={r.faction} />,
    sortValue: (r) => r.faction,
  },
  {
    id: 'contested',
    header: 'Contested',
    align: 'right',
    render: (r) => (
      <span className="inline-flex w-32 items-center gap-2">
        <span aria-hidden className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-xs bg-panel-2">
          <span
            className="block h-full"
            style={{ width: `${r.contested}%`, background: FW_COLORS[r.faction] }}
          />
        </span>
        <span className="w-9 text-right font-medium tabular-nums">{Math.round(r.contested)}%</span>
      </span>
    ),
    sortValue: (r) => r.contested,
  },
];

const CHANGE: DataTableColumn<FwRow> = {
  id: 'change',
  header: 'Today',
  align: 'right',
  render: (r) => <Change value={r.change} />,
  sortValue: (r) => r.change,
};

const ZONE: DataTableColumn<FwRow> = {
  id: 'zone',
  header: 'Position',
  phoneHidden: true,
  render: (r) => <span className="text-text-dim">{ZONES[r.zone]}</span>,
  sortValue: (r) => ZONES[r.zone],
};

const SAMPLE_HELD = [
  41, 41, 42, 42, 41, 42, 43, 43, 43, 44, 44, 43, 43, 44, 45, 45, 44, 44, 45, 46, 46, 45, 45, 46,
  46, 47, 46, 46, 47, 47,
];

function HeldOverTime({ sides }: { sides: Sides }) {
  const total = rowsOf(sides).length;
  const w = 1000;
  const h = 150;
  const step = w / SAMPLE_HELD.length;
  const y = (v: number) => h - (v / total) * h;
  const line = SAMPLE_HELD.map((v, i) => `${i ? 'L' : 'M'}${i * step},${y(v)} H${(i + 1) * step}`);
  return (
    <div className="flex gap-3">
      <div className="min-w-0 flex-1">
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-36 w-full">
          <rect width={w} height={h} fill={FW_COLORS[sides[1]]} opacity={0.22} />
          <path d={`${line.join(' ')} V${h} H0 Z`} fill={FW_COLORS[sides[0]]} opacity={0.3} />
          <path
            d={line.join(' ')}
            fill="none"
            stroke={TEXT}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="mt-1 flex justify-between text-xs text-text-dim">
          <span>30 days ago</span>
          <span>Today</span>
        </div>
      </div>
      <div className="flex h-36 w-20 flex-col justify-between py-1 text-sm">
        <span style={{ color: FW_COLORS[sides[1]] }}>
          {NAMES[sides[1]]} {heldBy(sides[1])}
        </span>
        <span style={{ color: FW_COLORS[sides[0]] }}>
          {NAMES[sides[0]]} {heldBy(sides[0])}
        </span>
      </div>
    </div>
  );
}

function WarzoneView({ sides }: { sides: Sides }) {
  const [all, setAll] = useState(false);
  const rows = useMemo(() => rowsOf(sides), [sides]);
  const close = rows.slice(0, 10);
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Warzone map" padded={false} className="flex flex-col">
          <WarzoneMap sides={sides} className="h-72 md:h-[25rem]" />
          <div className="border-t border-line px-3 py-2">
            <MapKey sides={sides} />
          </div>
        </Panel>
        <Panel title="Closest to capture" padded={false}>
          <DataTable
            label="Closest to capture"
            columns={[...CONTESTED, CHANGE, ZONE]}
            rows={all ? rows : close}
            rowKey={(r) => r.id}
            onRowClick={() => {}}
            density="compact"
            stackLayout="dense"
            defaultSort={{ columnId: 'contested', direction: 'desc' }}
          />
          <div className="border-t border-line p-2">
            <Button size="sm" onClick={() => setAll(!all)}>
              {all ? 'Show the closest 10' : `Show all ${rows.length} systems`}
            </Button>
          </div>
        </Panel>
      </div>
      <NewComponent name="Systems held over time (sample)">
        <Panel title="Systems held, last 30 days">
          <HeldOverTime sides={sides} />
        </Panel>
      </NewComponent>
    </>
  );
}

const level = (state: number, percent: number, tone: 'danger' | 'accent', label: string) => (
  <span className="inline-flex w-36 items-center gap-2">
    <ProgressBar label={label} decorative value={percent} tone={tone} className="min-w-0 flex-1" />
    <span className="w-14 text-right tabular-nums">Level {state}</span>
  </span>
);

const INSURGENCY_COLUMNS: DataTableColumn<InsurgencySystem>[] = [
  {
    id: 'system',
    header: 'System',
    primary: true,
    render: (r) => <SystemName {...r} />,
    sortValue: (r) => r.name,
  },
  {
    id: 'corruption',
    header: 'Corruption',
    render: (r) => level(r.corruption, r.corruptionPercent, 'danger', 'Corruption'),
    sortValue: (r) => r.corruptionPercent,
  },
  {
    id: 'suppression',
    header: 'Suppression',
    render: (r) => level(r.suppression, r.suppressionPercent, 'accent', 'Suppression'),
    sortValue: (r) => r.suppressionPercent,
  },
];

function Race({
  label,
  value,
  max,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  tone: 'danger' | 'accent';
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-text-dim">{label}</p>
      <p>
        <span className="text-4xl font-semibold tabular-nums">{value}</span>
        <span className="text-lg text-text-dim"> of {max} systems</span>
      </p>
      <ProgressBar label={label} value={value} max={max} tone={tone} size="md" />
    </div>
  );
}

function InsurgencyView({ row }: { row: InsurgencyRow }) {
  return (
    <div className="grid gap-4 stream:block stream:space-y-4 lg:grid-cols-[20rem_1fr]">
      <Panel title={`Base in ${row.base}`}>
        <div className="space-y-6 stream:grid stream:grid-cols-2 stream:gap-6 stream:space-y-0">
          <Race
            label="Pirates win: fully corrupted"
            value={row.corrupted}
            max={row.corruptionNeeded}
            tone="danger"
          />
          <Race
            label="Empires win: fully suppressed"
            value={row.suppressed}
            max={row.suppressionNeeded}
            tone="accent"
          />
        </div>
      </Panel>
      <Panel title="Systems in the insurgency" padded={false}>
        <DataTable
          label="Systems in the insurgency"
          columns={INSURGENCY_COLUMNS}
          rows={row.systems}
          rowKey={(r) => r.id}
          onRowClick={() => {}}
          density="compact"
          stackLayout="dense"
          defaultSort={{ columnId: 'corruption', direction: 'desc' }}
        />
      </Panel>
    </div>
  );
}

const TABS = ['Route Safety', 'Map', 'Pilot Lookup', 'Battles', 'Faction Warfare'].map((label) => ({
  id: label,
  label,
}));

function FactionWarfarePage({ initial }: { initial: View }) {
  const [view, setView] = useState<View>(initial);
  const card = (id: View) => ({ selected: view === id, onSelect: () => setView(id) });
  const insurgency = INSURGENCIES.find((i) => i.pirate === view);
  return (
    <div className="mx-auto max-w-page space-y-4">
      <PageHeader
        title="Travel"
        meta={<span className="text-xs text-text-dim">Updated 4 min ago</span>}
      />
      <Tabs tabsId="mock" label="Travel" value="Faction Warfare" onChange={() => {}} tabs={TABS} />
      <div className="grid grid-cols-2 gap-2 md:gap-4 lg:grid-cols-4">
        <WarzoneCard sides={WARZONES.south} {...card('south')} />
        <WarzoneCard sides={WARZONES.north} {...card('north')} />
        {INSURGENCIES.map((row) => (
          <InsurgencyCard key={row.pirate} row={row} {...card(row.pirate)} />
        ))}
      </div>
      {insurgency ? (
        <InsurgencyView row={insurgency} />
      ) : (
        <WarzoneView sides={WARZONES[view === 'north' ? 'north' : 'south']} />
      )}
    </div>
  );
}

function OnAir({ view }: { view: View }) {
  document.documentElement.setAttribute('data-stream-mode', '');
  document.documentElement.style.removeProperty('font-size');
  const insurgency = INSURGENCIES.find((i) => i.pirate === view);
  if (insurgency)
    return (
      <div className="flex h-screen flex-col gap-3 p-2">
        <h1 className="text-2xl font-semibold">{PIRATES[insurgency.pirate]} insurgency</h1>
        <InsurgencyView row={insurgency} />
      </div>
    );
  const sides = WARZONES[view === 'north' ? 'north' : 'south'];
  return (
    <div className="flex h-screen flex-col gap-3 p-2">
      <div className="space-y-2">
        <div className="flex items-end justify-between">
          {sides.map((f, i) => (
            <p key={f} className={cx('flex items-baseline gap-3', i === 1 && 'flex-row-reverse')}>
              <span className="text-5xl font-semibold tabular-nums">{heldBy(f)}</span>
              <span className="text-xl" style={{ color: FW_COLORS[f] }}>
                {NAMES[f]}
              </span>
            </p>
          ))}
        </div>
        <TugBar sides={sides} className="h-3" />
        <p className="text-center text-sm text-text-dim">Systems held now</p>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_1fr] gap-3">
        <Panel padded={false} fill className="flex min-h-0 flex-col">
          <WarzoneMap sides={sides} className="min-h-0 flex-1" stretch={0.95} />
        </Panel>
        <Panel title="Closest to capture" padded={false}>
          <DataTable
            label="Closest to capture"
            columns={CONTESTED}
            rows={rowsOf(sides).slice(0, 10)}
            rowKey={(r) => r.id}
          />
        </Panel>
      </div>
    </div>
  );
}

const meta = {
  title: 'mockups/FactionWarfare',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen', shell: { path: '/travel' } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Warzone: Story = { render: () => <FactionWarfarePage initial="south" /> };

export const North: Story = { render: () => <FactionWarfarePage initial="north" /> };

export const Insurgency: Story = { render: () => <FactionWarfarePage initial="guristas" /> };

export const OnAirWarzone: Story = {
  parameters: { shell: undefined },
  render: () => <OnAir view="south" />,
};

export const OnAirInsurgency: Story = {
  parameters: { shell: undefined },
  render: () => <OnAir view="guristas" />,
};
