import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import {
  Button,
  Eyebrow,
  Modal,
  PageHeader,
  Panel,
  SegmentedControl,
  Tabs,
  useTabsId,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { RowCaret } from '@/components/ui/RowCaret';
import { SearchInput } from '@/components/ui/SearchInput';
import { rowInteractiveClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { SecurityStatus } from '@/components/SecurityStatus';
import { cx } from '@/lib/cx';

type SideId = 'a' | 'b';

interface Hull {
  name: string;
  art: string;
  count: number;
  isk: number;
}
interface Group {
  name: string;
  hue: string;
  pilots: number;
  lost: number;
}
interface Side {
  id: SideId;
  groups: Group[];
  hulls: Hull[];
}

const SIDES: Record<SideId, Side> = {
  a: {
    id: 'a',
    groups: [
      { name: 'Northwind Compact', hue: '#3d6fb4', pilots: 61, lost: 9 },
      { name: 'Halcyon Reach', hue: '#4b8f8c', pilots: 22, lost: 4 },
      { name: 'Ember Tide Collective', hue: '#7a5aa6', pilots: 8, lost: 1 },
    ],
    hulls: [
      { name: 'Eagle', art: 'cruiser', count: 9, isk: 3.15e9 },
      { name: 'Basilisk', art: 'cruiser', count: 2, isk: 0.62e9 },
      { name: 'Sabre', art: 'destroyer', count: 3, isk: 0.27e9 },
      { name: 'Capsule', art: 'capsule', count: 7, isk: 0.21e9 },
    ],
  },
  b: {
    id: 'b',
    groups: [
      { name: 'Ironwake Pact', hue: '#a8643a', pilots: 48, lost: 13 },
      { name: 'Sable Meridian', hue: '#8c3f56', pilots: 31, lost: 5 },
      { name: 'Lantern Guard', hue: '#9a8436', pilots: 12, lost: 2 },
    ],
    hulls: [
      { name: 'Apocalypse Navy Issue', art: 'battleship', count: 11, isk: 8.8e9 },
      { name: 'Revelation', art: 'capital', count: 1, isk: 4.4e9 },
      { name: 'Guardian', art: 'cruiser', count: 4, isk: 1.28e9 },
      { name: 'Capsule', art: 'capsule', count: 12, isk: 1.1e9 },
      { name: 'Damnation', art: 'battlecruiser', count: 1, isk: 0.61e9 },
      { name: 'Stiletto', art: 'frigate', count: 3, isk: 0.15e9 },
    ],
  },
};
const UNPLACED_ISK = 0.11e9;

const LOSSES: {
  hull: string;
  art: string;
  pilot: string;
  group: string;
  side: SideId;
  time: string;
  isk: number;
}[] = [
  {
    hull: 'Revelation',
    art: 'capital',
    pilot: 'Tovan Rusk',
    group: 'Sable Meridian',
    side: 'b',
    time: '21:41',
    isk: 4.4e9,
  },
  {
    hull: 'Apocalypse Navy Issue',
    art: 'battleship',
    pilot: 'Mira Callow',
    group: 'Ironwake Pact',
    side: 'b',
    time: '21:19',
    isk: 1.12e9,
  },
  {
    hull: 'Capsule',
    art: 'capsule',
    pilot: 'Mira Callow',
    group: 'Ironwake Pact',
    side: 'b',
    time: '21:20',
    isk: 0.92e9,
  },
  {
    hull: 'Damnation',
    art: 'battlecruiser',
    pilot: 'Oren Vael',
    group: 'Ironwake Pact',
    side: 'b',
    time: '21:33',
    isk: 0.61e9,
  },
  {
    hull: 'Eagle',
    art: 'cruiser',
    pilot: 'Jessa Thorne',
    group: 'Northwind Compact',
    side: 'a',
    time: '21:12',
    isk: 0.41e9,
  },
];

const DOT: Record<SideId, string> = { a: 'bg-kind-calendar-event', b: 'bg-kind-industry-job' };
const sum = (list: number[]) => list.reduce((total, n) => total + n, 0);
const isk = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(n >= 1e10 ? 1 : 2)}B` : `${Math.round(n / 1e6)}M`;
const iskOf = (side: Side) => sum(side.hulls.map((h) => h.isk));
const shipsOf = (side: Side) =>
  sum(side.hulls.filter((h) => h.name !== 'Capsule').map((h) => h.count));
const podsOf = (side: Side) =>
  sum(side.hulls.filter((h) => h.name === 'Capsule').map((h) => h.count));
const pilotsOf = (side: Side) => sum(side.groups.map((g) => g.pilots));

function Ship({ art }: { art: string }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-xs border border-line bg-panel-2">
      <img src={`/images/ship-tree/class/${art}.png`} alt="" className="size-6 object-contain" />
    </span>
  );
}
function Logo({ group, large }: { group: Group; large?: boolean }) {
  return (
    <span
      style={{ background: group.hue }}
      className={cx(
        'grid shrink-0 place-items-center rounded-xs font-semibold text-text',
        large ? 'size-11 text-base' : 'size-6 text-[0.625rem]'
      )}
    >
      {group.name
        .split(' ')
        .map((word) => word[0])
        .join('')
        .slice(0, 2)}
    </span>
  );
}
function Dot({ side }: { side: SideId }) {
  return (
    <span aria-hidden className={cx('inline-block size-2.5 shrink-0 rounded-full', DOT[side])} />
  );
}

function Travel({ children }: { children: ReactNode }) {
  const tabsId = useTabsId();
  return (
    <div className="mx-auto max-w-page space-y-4 stream:space-y-0">
      <div className="space-y-4 stream:hidden">
        <PageHeader title="Travel" />
        <Tabs
          tabsId={tabsId}
          label="Travel"
          value="battles"
          onChange={() => {}}
          tabs={[
            { id: 'route', label: 'Route Safety' },
            { id: 'map', label: 'Map' },
            { id: 'pilot', label: 'Pilot Lookup' },
            { id: 'battles', label: 'Battles' },
            { id: 'fw', label: 'Faction Warfare' },
          ]}
        />
      </div>
      {children}
    </div>
  );
}

function Hero() {
  const a = iskOf(SIDES.a);
  const b = iskOf(SIDES.b);
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">
            Battle in <span className="text-accent">Tama</span> <SecurityStatus security={0.3} />
          </h2>
          <p className="text-sm text-text-dim">The Citadel · Dec 22, 21:04 to 21:52 · 48 minutes</p>
        </div>
        <div className="flex items-start gap-6 max-md:w-full max-md:justify-between">
          <p className="md:text-right">
            <span className={eyebrowClassName}>ISK destroyed</span>
            <span className="block text-2xl font-semibold tabular-nums">
              {isk(a + b + UNPLACED_ISK)}
            </span>
          </p>
          <div className="flex gap-2 stream:hidden">
            <Button variant="primary">Share</Button>
          </div>
        </div>
      </div>
      <div className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-xs" aria-hidden>
        <span className={DOT.a} style={{ flexGrow: a }} />
        <span className={DOT.b} style={{ flexGrow: b }} />
      </div>
      <div className="mt-1.5 flex justify-between gap-4 text-sm tabular-nums">
        <span className="flex items-center gap-1.5">
          <Dot side="a" />
          <span>
            {SIDES.a.groups[0]!.name} side lost <b className="font-semibold">{isk(a)}</b>
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-right">
            {SIDES.b.groups[0]!.name} side lost <b className="font-semibold">{isk(b)}</b>
          </span>
          <Dot side="b" />
        </span>
      </div>
    </Panel>
  );
}

function SidePanel({ side }: { side: Side }) {
  const lead = side.groups[0]!;
  return (
    <Panel>
      <div className="flex items-center gap-3">
        <Logo group={lead} large />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-base font-semibold">
            <Dot side={side.id} />
            <span className="truncate text-accent">{lead.name}</span>
          </p>
          <p className="truncate text-xs text-text-dim">
            with{' '}
            {side.groups
              .slice(1)
              .map((g) => g.name)
              .join(' and ')}
          </p>
        </div>
      </div>
      <p className="mt-3 border-y border-line py-2 text-sm">
        <b className="font-semibold">{shipsOf(side)} ships</b> and {podsOf(side)} pods lost
        <span className="text-text-dim"> · {pilotsOf(side)} pilots seen</span>
      </p>
      <div className="mt-3 grid gap-x-6 gap-y-4 xl:grid-cols-2 stream:block">
        <section className="stream:hidden">
          <Eyebrow>Who was there</Eyebrow>
          <ul className="divide-y divide-line text-sm">
            {side.groups.map((group) => (
              <li key={group.name} className="flex items-center gap-2 py-1.5">
                <Logo group={group} />
                <span className="min-w-0 flex-1 truncate text-accent">{group.name}</span>
                <span className="shrink-0 text-right text-xs text-text-dim tabular-nums">
                  {group.pilots} pilots · {group.lost} lost
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <Eyebrow>Ships lost</Eyebrow>
          <ul className="divide-y divide-line text-sm">
            {side.hulls.map((hull, index) => (
              <li
                key={hull.name}
                className={cx('flex items-center gap-2 py-1', index > 2 && 'stream:hidden')}
              >
                <Ship art={hull.art} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-accent">{hull.name}</span>{' '}
                  <span className="text-text-dim">×{hull.count}</span>
                </span>
                <span className="shrink-0 tabular-nums">{isk(hull.isk)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Panel>
  );
}

function Losses() {
  const [order, setOrder] = useState<'biggest' | 'time'>('biggest');
  return (
    <Panel
      title="Losses"
      padded={false}
      actions={
        <span className="stream:hidden">
          <SegmentedControl
            label="Order"
            size="sm"
            value={order}
            onChange={setOrder}
            options={[
              { value: 'biggest', label: 'Biggest first' },
              { value: 'time', label: 'As it happened' },
            ]}
          />
        </span>
      }
    >
      <ul className="divide-y divide-line text-sm">
        {LOSSES.map((loss, index) => (
          <li key={loss.pilot + loss.hull} className={cx(index > 2 && 'stream:hidden')}>
            <button
              type="button"
              className={cx(
                'flex w-full items-center gap-3 px-3 py-1.5 text-left',
                rowInteractiveClassName
              )}
            >
              <Ship art={loss.art} />
              <span className="min-w-0 flex-1 md:grid md:grid-cols-2 md:items-center md:gap-4">
                <span className="block truncate font-semibold">{loss.hull}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-text-dim max-md:text-xs">
                  <Dot side={loss.side} />
                  <span className="truncate">
                    {loss.pilot} · {loss.group}
                  </span>
                </span>
              </span>
              <span className="w-12 shrink-0 text-right text-text-dim tabular-nums max-md:hidden">
                {loss.time}
              </span>
              <span className="w-14 shrink-0 text-right font-semibold tabular-nums">
                {isk(loss.isk)}
              </span>
              <span className="stream:hidden">
                <RowCaret />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="border-t border-line p-2 stream:hidden">
        <Button variant="ghost" size="sm">
          Show all 54 losses
        </Button>
      </div>
    </Panel>
  );
}

function SideNote({ onEdit }: { onEdit: () => void }) {
  return (
    <p className="text-sm text-text-dim stream:hidden">
      Sides are worked out from who shot whom. 2 corporations (3 pilots, 1 ship lost) didn&apos;t
      fit either side.{' '}
      <button type="button" onClick={onEdit} className="text-accent underline">
        Edit sides
      </button>
    </p>
  );
}

function EditSides({ onClose }: { onClose: () => void }) {
  const rows: (Group & { on: SideId | 'out'; note?: string })[] = [
    ...SIDES.a.groups.map((g) => ({ ...g, on: 'a' as const })),
    ...SIDES.b.groups.map((g) => ({ ...g, on: 'b' as const })),
    {
      name: 'Dusk Cartography',
      hue: '#4d5a6b',
      pilots: 2,
      lost: 1,
      on: 'out',
      note: 'Shot at both sides',
    },
    {
      name: 'Quiet Harbor Salvage',
      hue: '#5b6b4d',
      pilots: 1,
      lost: 0,
      on: 'out',
      note: 'Shot at both sides',
    },
  ];
  const [picks, setPicks] = useState(() => new Map(rows.map((row) => [row.name, row.on])));
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit sides"
      placement="medium"
      sheetOnPhone
      footer={
        <div className="flex w-full justify-between gap-2">
          <Button variant="ghost">Reset</Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <p className="mb-2 text-sm text-text-dim">
        Changes your view and any link you share from here. Nobody else&apos;s report changes.
      </p>
      <ul className="divide-y divide-line text-sm">
        {rows.map((row) => (
          <li key={row.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
            <Logo group={row} />
            <span className="min-w-0 flex-1 max-md:basis-[80%]">
              <span className="block truncate">{row.name}</span>
              <span className="block text-xs text-text-dim">
                {row.pilots} {row.pilots === 1 ? 'pilot' : 'pilots'}
                {row.note ? ` · ${row.note}` : ''}
              </span>
            </span>
            <SegmentedControl
              label={`Side for ${row.name}`}
              className="max-md:w-full md:!w-80"
              fill
              size="sm"
              value={picks.get(row.name)!}
              onChange={(on) => setPicks(new Map(picks).set(row.name, on))}
              options={[
                { value: 'a', label: 'Northwind' },
                { value: 'b', label: 'Ironwake' },
                { value: 'out', label: 'Neither' },
              ]}
            />
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function Report({ editing = false }: { editing?: boolean }) {
  const [open, setOpen] = useState(editing);
  const edit = () => setOpen(true);
  return (
    <Travel>
      <div className="space-y-3 stream:space-y-2">
        <a href="#battles" className="text-sm text-accent stream:hidden">
          ‹ All battles
        </a>
        <Hero />
        <div className="grid gap-3 md:grid-cols-2 stream:gap-2">
          <SidePanel side={SIDES.a} />
          <SidePanel side={SIDES.b} />
        </div>
        <SideNote onEdit={edit} />
        <Losses />
      </div>
      {open && <EditSides onClose={() => setOpen(false)} />}
    </Travel>
  );
}

const BATTLES = [
  {
    system: 'Tama',
    sec: 0.3,
    region: 'The Citadel',
    when: 'Dec 22, 21:04',
    a: 'Northwind Compact +2',
    b: 'Ironwake Pact +2',
    pilots: 185,
    ships: 35,
    isk: 20.7e9,
    live: false,
  },
  {
    system: 'Ahbazon',
    sec: 0.4,
    region: 'Genesis',
    when: 'Dec 24, 14:38',
    a: 'Lantern Guard',
    b: 'Coldwater Syndicate +1',
    pilots: 64,
    ships: 18,
    isk: 6.42e9,
    live: true,
  },
  {
    system: 'Rancer',
    sec: 0.4,
    region: 'Sinq Laison',
    when: 'Dec 24, 03:12',
    a: 'Halcyon Reach',
    b: 'Sable Meridian',
    pilots: 41,
    ships: 22,
    isk: 3.18e9,
    live: false,
  },
  {
    system: 'Amamake',
    sec: 0.4,
    region: 'Heimatar',
    when: 'Dec 23, 19:55',
    a: 'Ember Tide Collective +3',
    b: 'Ironwake Pact',
    pilots: 57,
    ships: 26,
    isk: 1.94e9,
    live: false,
  },
];

function BattleList() {
  const [span, setSpan] = useState<'day' | 'week'>('week');
  return (
    <Travel>
      <Panel>
        <SearchInput
          aria-label="Find a battle"
          placeholder="Paste a killmail link, or type a system"
        />
      </Panel>
      <Panel
        title="Biggest battles"
        padded={false}
        actions={
          <SegmentedControl
            label="Period"
            size="sm"
            value={span}
            onChange={setSpan}
            options={[
              { value: 'day', label: '24 hours' },
              { value: 'week', label: '7 days' },
            ]}
          />
        }
      >
        <ul className="divide-y divide-line text-sm">
          {BATTLES.map((battle) => (
            <li key={battle.system}>
              <button
                type="button"
                className={cx(
                  'flex w-full items-center gap-3 px-3 py-2.5 text-left',
                  rowInteractiveClassName
                )}
              >
                <span className="min-w-0 flex-1 md:grid md:grid-cols-[14rem_1fr_11rem] md:items-center md:gap-4">
                  <span className="block">
                    <span className="flex items-center gap-2 font-semibold">
                      {battle.system} <SecurityStatus security={battle.sec} />
                      {battle.live && <Pill tone="warning">Still going</Pill>}
                    </span>
                    <span className="block text-xs text-text-dim">
                      {battle.region} · {battle.when}
                    </span>
                  </span>
                  <span className="block min-w-0 max-md:mt-1">
                    {battle.a} <span className="text-text-dim">against</span> {battle.b}
                  </span>
                  <span className="block text-xs text-text-dim tabular-nums md:text-right">
                    {battle.pilots} pilots · {battle.ships} ships lost
                  </span>
                </span>
                <span className="w-14 shrink-0 text-right font-semibold tabular-nums">
                  {isk(battle.isk)}
                </span>
                <RowCaret />
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    </Travel>
  );
}

const meta = {
  title: 'mockups/BattleReport',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen', shell: { path: '/travel/battles' } },
  render: () => <Report />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Battle: Story = {};
export const EditingSides: Story = { render: () => <Report editing /> };
export const List: Story = { render: () => <BattleList /> };
