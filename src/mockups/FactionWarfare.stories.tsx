import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Button,
  CachedNotice,
  DataTable,
  EmptyState,
  Eyebrow,
  PageHeader,
  Panel,
  ProgressBar,
  Spinner,
  Tabs,
  type DataTableColumn,
  type DataTableSort,
} from '@/components/ui';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { EmpireFaction } from '@/engine/empireFactions';
import { FW_COLORS } from '@/engine/starMap/layerScales';
import { regionLayout } from '@/engine/starMap/regionLayout';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { DANGER_COLOR, TEXT, TEXT_DIM } from '@/features/travel/starMap/canvasKit';
import { defineLayer, type LayerData, type MapLayer } from '@/features/travel/starMap/layers/types';
import { StarMap } from '@/features/travel/starMap/StarMap';
import { useStarMapModel } from '@/features/travel/starMap/useStarMapModel';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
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
            <span className="text-xl font-semibold tabular-nums">{heldBy(f)}</span>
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
        <span className="text-xl font-semibold tabular-nums">{row.corrupted}</span>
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
      <span className="block text-xs text-text-dim">Systems fully corrupted</span>
    </StatusCard>
  );
}

const HOT = 25;
const ACCENT = '#57c7f4';

function warzoneModel(
  model: StarMapModel,
  ids: ReadonlySet<number>,
  stretch: number,
  hotIds: ReadonlySet<number>,
  gap: number
): StarMapModel {
  const members = model.systems.filter((s) => ids.has(s.id));
  const xs = members.map((s) => s.x);
  const ys = members.map((s) => s.y);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const labelRoom = members
    .filter((s) => hotIds.has(s.id))
    .map((s) => ({ x: s.x + span * 0.08, y: s.y }));
  const inRegion = (id: number) => placed.filter((s) => s.regionId === id);
  const { points, size } = regionLayout([...members, ...labelRoom], gap);
  const placed: MapSystem[] = members.map((s, i) => ({
    ...s,
    x: points[i].x * stretch,
    y: points[i].y,
  }));
  const right = Math.max(...placed.map((s) => s.x));
  const systems: MapSystem[] = [
    ...placed,
    { ...placed[0], id: -1, name: '', x: right + 170, y: size / 2 },
    { ...placed[0], id: -2, name: '', x: right / 2, y: Math.min(...placed.map((s) => s.y)) - 95 },
  ];
  const byId = new Map(systems.map((s) => [s.id, s]));
  return {
    ...model,
    regionView: true,
    warzoneView: true,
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
    regions: model.regions.flatMap((r) => {
      const own = inRegion(r.id);
      if (own.length < 5) return [];
      return [
        {
          ...r,
          x: own.reduce((sum, s) => sum + s.x, 0) / own.length,
          y: Math.min(...own.map((s) => s.y)) - 75,
        },
      ];
    }),
  };
}

const contestedText = (contested: number) =>
  contested >= 100 ? 'Vulnerable' : `${Math.min(99, Math.round(contested))}%`;

const WAR_LAYER = defineLayer<FwRow>({
  id: 'warzone',
  order: 1,
  labelKey: 'travel.starMap.layer.factionWarfare',
  load: () => Promise.reject(new Error('mockup')),
  dot: (_s, v) => {
    if (!v) return { fill: null, r: 0 };
    const color = FW_COLORS[v.faction];
    if (v.contested >= 100) return { fill: color, r: 7, ring: TEXT, arc: 1 };
    const quarters = Math.floor(v.contested / 25);
    return quarters === 0
      ? { fill: color, r: 4 }
      : { fill: color, r: 4, ring: color, arc: quarters / 4 };
  },
  figure: (_s, v) =>
    v && v.contested >= HOT ? { text: contestedText(v.contested), color: TEXT } : null,
  nameIds: (data) =>
    [...data.values].flatMap(([id, v]) => ((v as FwRow).contested >= HOT ? [id] : [])),
  legend: () => [],
});

function SystemsMap<T>({
  values,
  hot,
  layer,
  className,
  stretch = 1.5,
  gap = 92,
}: {
  values: ReadonlyMap<number, T>;
  hot: ReadonlySet<number>;
  layer: MapLayer;
  className: string;
  stretch?: number;
  gap?: number;
}) {
  const load = useStarMapModel();
  const map = load.status === 'ready' ? load.data : null;
  const shown = useMemo(
    () => (map ? warzoneModel(map, new Set(values.keys()), stretch, hot, gap) : null),
    [map, values, stretch, hot, gap]
  );
  const data = useMemo<LayerData<unknown>>(
    () => ({ values, fetchedAt: null, status: 'ready' }),
    [values]
  );
  const [selected, setSelected] = useState<number | null>(null);
  if (!shown)
    return (
      <div className={cx('flex items-center justify-center', className)}>
        <Spinner />
      </div>
    );
  return (
    <StarMap
      className={className}
      model={shown}
      layer={layer}
      data={data}
      selectedId={selected}
      onSelect={setSelected}
      hideMyLocation
    />
  );
}

function WarzoneMap({
  rows,
  ...rest
}: {
  rows: readonly FwRow[];
  className: string;
  stretch?: number;
}) {
  const values = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const hot = useMemo(
    () => new Set(rows.flatMap((r) => (r.contested >= HOT ? [r.id] : []))),
    [rows]
  );
  return <SystemsMap key={rows[0].id} values={values} hot={hot} layer={WAR_LAYER} {...rest} />;
}

const INSURGENCY_LAYER = defineLayer<InsurgencySystem>({
  id: 'insurgency',
  order: 1,
  labelKey: 'travel.starMap.layer.factionWarfare',
  load: () => Promise.reject(new Error('mockup')),
  dot: (_s, v) => {
    if (!v) return { fill: null, r: 0 };
    if (v.suppressionPercent >= 100) return { fill: ACCENT, r: 7, ring: ACCENT, arc: 1 };
    if (v.corruptionPercent >= 100) return { fill: DANGER_COLOR, r: 7, ring: DANGER_COLOR, arc: 1 };
    const quarters = Math.floor(v.corruptionPercent / 25);
    return quarters === 0
      ? { fill: TEXT_DIM, r: 4 }
      : { fill: TEXT_DIM, r: 4, ring: DANGER_COLOR, arc: quarters / 4 };
  },
  figure: (_s, v) => (v ? { text: insurgencyText(v), color: TEXT_DIM } : null),
  nameIds: (data) => [...data.values.keys()],
  legend: () => [],
});

const insurgencyText = (v: InsurgencySystem) =>
  v.suppressionPercent >= 100
    ? 'Suppressed'
    : v.corruptionPercent >= 100
      ? 'Corrupted'
      : `${Math.min(99, Math.round(v.corruptionPercent))}%`;

function InsurgencyMap({
  row,
  ...rest
}: {
  row: InsurgencyRow;
  className: string;
  stretch?: number;
}) {
  const values = useMemo(() => new Map(row.systems.map((r) => [r.id, r])), [row]);
  const hot = useMemo(() => new Set(values.keys()), [values]);
  return (
    <SystemsMap
      key={row.pirate}
      values={values}
      hot={hot}
      gap={210}
      layer={INSURGENCY_LAYER}
      {...rest}
    />
  );
}

function MapKey({ sides }: { sides: Sides }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-dim">
      {sides.map((f) => (
        <Holder key={f} faction={f} />
      ))}
      <span>Ring fills toward capture</span>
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
      <span className="text-accent stream:text-text">{name}</span>
      <SecurityStatus security={security} className="text-xs" />
    </span>
  );
}

function Change({ value }: { value: number }) {
  if (Math.abs(value) < 0.5)
    return (
      <span className="text-text-dim">
        0<span className="sm:hidden"> today</span>
      </span>
    );
  return (
    <span className="tabular-nums">
      {value > 0 ? '▲ ' : '▼ '}
      {Math.abs(value).toFixed(1)}
      <span className="sm:hidden"> today</span>
    </span>
  );
}

const CONTESTED: DataTableColumn<FwRow>[] = [
  {
    id: 'system',
    header: 'System',
    primary: true,
    render: (r) => (
      <span className="flex items-baseline gap-2 sm:block">
        <SystemName {...r} />
        <span className="block text-xs text-text-dim">{r.region}</span>
      </span>
    ),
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
          <span className="block h-full" style={{ width: `${r.contested}%`, background: TEXT }} />
        </span>
        <span className="min-w-9 text-right font-medium tabular-nums">
          {contestedText(r.contested)}
        </span>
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
  render: (r) => <span className="text-text-dim">{ZONES[r.zone]}</span>,
  sortValue: (r) => ZONES[r.zone],
};

const SAMPLE_HELD = [
  41, 41, 42, 42, 41, 42, 43, 43, 43, 44, 44, 43, 43, 44, 45, 45, 44, 44, 45, 46, 46, 45, 45, 46,
  46, 47, 46, 46, 47, 47,
];

function HeldOverTime({ sides }: { sides: Sides }) {
  const lead = heldBy(sides[0]) >= heldBy(sides[1]) ? sides[0] : sides[1];
  const held = SAMPLE_HELD.map((v) => v + heldBy(lead) - SAMPLE_HELD[SAMPLE_HELD.length - 1]);
  const w = 1000;
  const h = 100;
  const low = Math.min(...held) - 1;
  const high = Math.max(...held) + 1;
  const step = w / held.length;
  const y = (v: number) => h - ((v - low) / (high - low)) * h;
  const line = held.map((v, i) => `${i ? 'L' : 'M'}${i * step},${y(v)} H${(i + 1) * step}`);
  return (
    <div className="flex gap-3 text-xs text-text-dim">
      <div className="flex h-28 flex-col justify-between text-right tabular-nums">
        <span>{high}</span>
        <span>{low}</span>
      </div>
      <div className="min-w-0 flex-1">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="none"
          className="h-28 w-full border-y border-line"
        >
          <path
            d={line.join(' ')}
            fill="none"
            stroke={FW_COLORS[lead]}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="mt-1 flex justify-between">
          <span>30 days ago</span>
          <span>Today</span>
        </div>
      </div>
    </div>
  );
}

function ClosestList({ rows, limit }: { rows: readonly FwRow[]; limit: number }) {
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState<DataTableSort>({ columnId: 'contested', direction: 'desc' });
  const isPhone = useIsPhone();
  const columns = isPhone ? [...CONTESTED, CHANGE] : [...CONTESTED, CHANGE, ZONE];
  const value = columns.find((c) => c.id === sort.columnId)?.sortValue;
  const sign = sort.direction === 'desc' ? -1 : 1;
  const sorted = [...rows].sort((a, b) => {
    const [x, y] = [value?.(a) ?? '', value?.(b) ?? ''];
    return x === y ? 0 : x > y ? sign : -sign;
  });
  return (
    <Panel title="Closest to capture" padded={false}>
      <DataTable
        label="Closest to capture"
        columns={columns}
        rows={all ? sorted : sorted.slice(0, limit)}
        rowKey={(r) => r.id}
        onRowClick={() => {}}
        density="compact"
        stackLayout="dense"
        sort={sort}
        onSortChange={setSort}
      />
      <div className="border-t border-line p-2">
        <Button size="sm" onClick={() => setAll(!all)}>
          {all ? `Show the first ${limit}` : `Show all ${rows.length} systems`}
        </Button>
      </div>
    </Panel>
  );
}

function WarzoneView({ sides }: { sides: Sides }) {
  const isPhone = useIsPhone();
  const rows = useMemo(() => rowsOf(sides), [sides]);
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <ClosestList key={sides[0]} rows={rows} limit={isPhone ? 5 : 10} />
        <Panel title="Warzone map" padded={false} className="flex flex-col lg:order-first">
          <WarzoneMap rows={rows} className="h-80 md:h-[27rem]" />
          <div className="border-t border-line px-3 py-2">
            <MapKey sides={sides} />
          </div>
        </Panel>
      </div>
      <NewComponent name="Systems held over time (sample)">
        <Panel
          title={`${NAMES[sides[0]]} systems held`}
          meta={`+${SAMPLE_HELD[29] - SAMPLE_HELD[0]} in 30 days`}
        >
          <HeldOverTime sides={sides} />
        </Panel>
      </NewComponent>
    </>
  );
}

const level = (state: number, percent: number, tone: 'danger' | 'accent', label: string) => (
  <span className="flex w-full items-center gap-2 sm:w-36 stream:w-44">
    <span className="w-24 text-text-dim sm:hidden">{label}</span>
    <ProgressBar label={label} decorative value={percent} tone={tone} className="min-w-0 flex-1" />
    <span className="shrink-0 text-right tabular-nums">Level {state}</span>
  </span>
);

const REGION_OF = new Map(FW_ROWS.map((r) => [r.id, r.region]));
const BASES = new Set(INSURGENCIES.map((i) => i.base));

const INSURGENCY_COLUMNS: DataTableColumn<InsurgencySystem>[] = [
  {
    id: 'system',
    header: 'System',
    primary: true,
    render: (r) => (
      <span className="flex items-baseline gap-2">
        <SystemName {...r} />
        <span className="text-xs text-text-dim stream:hidden">{REGION_OF.get(r.id)}</span>
        {BASES.has(r.name) && <span className="text-xs font-semibold text-danger">Base</span>}
      </span>
    ),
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

const PHONE_LEVELS: DataTableColumn<InsurgencySystem> = {
  id: 'levels',
  header: 'Corruption and suppression',
  render: (r) => (
    <span className="block w-[19rem] max-w-full space-y-1">
      {level(r.corruption, r.corruptionPercent, 'danger', 'Corruption')}
      {level(r.suppression, r.suppressionPercent, 'accent', 'Suppression')}
    </span>
  ),
  sortValue: (r) => r.corruptionPercent,
};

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
    <div className="flex items-center gap-3 stream:block stream:space-y-2">
      <p className="w-40 shrink-0 text-sm text-text-dim stream:w-auto stream:text-base">{label}</p>
      <ProgressBar
        label={label}
        value={value}
        max={max}
        tone={tone}
        size="md"
        className="min-w-0 flex-1 stream:hidden"
      />
      <p className="shrink-0 text-sm tabular-nums stream:text-xl">
        <span className="font-semibold stream:text-3xl">{value}</span>
        <span className="text-text-dim"> of {max}</span>
      </p>
      <ProgressBar
        label={label}
        decorative
        value={value}
        max={max}
        tone={tone}
        size="md"
        className="hidden stream:block"
      />
    </div>
  );
}

function RaceToWin({ row }: { row: InsurgencyRow }) {
  return (
    <Panel title="Race to win" className="stream:shrink-0">
      <div className="grid gap-x-8 gap-y-3 stream:grid-cols-2 md:grid-cols-2">
        <Race
          label="Pirates: corrupted"
          value={row.corrupted}
          max={row.corruptionNeeded}
          tone="danger"
        />
        <Race
          label="Empires: suppressed"
          value={row.suppressed}
          max={row.suppressionNeeded}
          tone="accent"
        />
      </div>
    </Panel>
  );
}

function InsurgencyKey({ row }: { row: InsurgencyRow }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-dim">
      <span>Base in {row.base}</span>
      <span>Red ring fills with corruption</span>
      <span>Blue is suppressed</span>
    </span>
  );
}

const unsorted = <T,>(columns: readonly DataTableColumn<T>[]) =>
  columns.map((c) => ({ ...c, sortValue: undefined }));

function InsurgencyView({ row, onAir = false }: { row: InsurgencyRow; onAir?: boolean }) {
  const isPhone = useIsPhone();
  return (
    <>
      <RaceToWin row={row} />
      <div className="grid gap-4 stream:min-h-0 stream:flex-1 stream:grid-cols-[2fr_3fr] lg:grid-cols-2">
        <Panel title="Systems in the insurgency" padded={false}>
          <DataTable
            label="Systems in the insurgency"
            columns={
              onAir
                ? unsorted(INSURGENCY_COLUMNS)
                : isPhone
                  ? [INSURGENCY_COLUMNS[0], PHONE_LEVELS]
                  : INSURGENCY_COLUMNS
            }
            rows={row.systems}
            rowKey={(r) => r.id}
            onRowClick={onAir ? undefined : () => {}}
            density="compact"
            stackLayout="dense"
            defaultSort={
              onAir ? undefined : { columnId: isPhone ? 'levels' : 'corruption', direction: 'desc' }
            }
          />
        </Panel>
        <Panel
          title="Insurgency map"
          padded={false}
          fill={onAir}
          className="flex min-h-0 flex-col lg:order-first"
        >
          <InsurgencyMap
            row={row}
            className={onAir ? 'min-h-0 flex-1' : 'h-80'}
            stretch={onAir ? 0.95 : 1.5}
          />
          <div className="border-t border-line px-3 py-2">
            <InsurgencyKey row={row} />
          </div>
        </Panel>
      </div>
    </>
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
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-8">
        <div className="space-y-2">
          <Eyebrow>Warzones</Eyebrow>
          <div className="grid grid-cols-2 gap-2 md:gap-4">
            <WarzoneCard sides={WARZONES.south} {...card('south')} />
            <WarzoneCard sides={WARZONES.north} {...card('north')} />
          </div>
        </div>
        <div className="space-y-2">
          <Eyebrow>Insurgencies</Eyebrow>
          <div className="grid grid-cols-2 gap-2 md:gap-4">
            {INSURGENCIES.map((row) => (
              <InsurgencyCard key={row.pirate} row={row} {...card(row.pirate)} />
            ))}
          </div>
        </div>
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
        <div className="flex items-baseline justify-between">
          <h1 className="text-xl font-semibold">{PIRATES[insurgency.pirate]} insurgency</h1>
          <span className="text-sm text-text-dim">Updated 4 min ago</span>
        </div>
        <InsurgencyView row={insurgency} onAir />
      </div>
    );
  const sides = WARZONES[view === 'north' ? 'north' : 'south'];
  return (
    <div className="flex h-screen flex-col gap-3 p-2">
      <div className="space-y-2">
        <div className="flex items-end justify-between">
          {sides.map((f, i) => (
            <p key={f} className={cx('flex items-baseline gap-3', i === 1 && 'flex-row-reverse')}>
              <span className="text-3xl font-semibold tabular-nums">{heldBy(f)}</span>
              <span className="text-xl" style={{ color: FW_COLORS[f] }}>
                {NAMES[f]}
              </span>
            </p>
          ))}
        </div>
        <TugBar sides={sides} className="h-3" />
        <p className="text-center text-sm text-text-dim">Systems held, updated 4 min ago</p>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_1fr] gap-3">
        <Panel padded={false} fill className="flex min-h-0 flex-col">
          <WarzoneMap rows={rowsOf(sides)} className="min-h-0 flex-1" stretch={1.05} />
          <div className="border-t border-line px-3 py-2">
            <MapKey sides={sides} />
          </div>
        </Panel>
        <Panel title="Closest to capture" padded={false}>
          <DataTable
            label="Closest to capture"
            columns={unsorted([...CONTESTED, CHANGE])}
            rows={rowsOf(sides).slice(0, 8)}
            rowKey={(r) => r.id}
          />
        </Panel>
      </div>
    </div>
  );
}

const VULNERABLE = rowsOf(WARZONES.north).map((r, i) => (i ? r : { ...r, contested: 100 }));

const THREE_HOURS_AGO = Date.now() - 3 * 3600_000;

function StateSheet() {
  return (
    <div className="mx-auto max-w-page space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="A system is vulnerable" padded={false}>
          <WarzoneMap rows={VULNERABLE} className="h-80" />
        </Panel>
        <ClosestList rows={VULNERABLE} limit={6} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Loading">
          <div className="flex h-28 items-center justify-center">
            <Spinner />
          </div>
        </Panel>
        <Panel title="One feed failed">
          <EmptyState title="Couldn't load the warzone" action={<Button size="sm">Retry</Button>} />
        </Panel>
        <Panel title="Old data">
          <CachedNotice fetchedAt={THREE_HOURS_AGO} refreshFailed />
        </Panel>
        <Panel title="No insurgency running">
          <EmptyState title="No active insurgency" hint="Last one ended 2 days ago" />
        </Panel>
        <Panel title="No history yet">
          <EmptyState title="History starts Dec 24" hint="The line grows from there" />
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

export const States: Story = { render: () => <StateSheet /> };
