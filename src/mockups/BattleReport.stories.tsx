import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import {
  Button,
  DataAgeBadge,
  EmptyState,
  Eyebrow,
  Modal,
  PageHeader,
  Panel,
  SegmentedControl,
  Spinner,
  Tabs,
  useTabsId,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { RowCaret } from '@/components/ui/RowCaret';
import { SearchInput } from '@/components/ui/SearchInput';
import { rowInteractiveClassName } from '@/components/ui/controlStyles';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { SecurityStatus } from '@/components/SecurityStatus';
import { cx } from '@/lib/cx';

type SideId = 'a' | 'b' | 'c';
type Place = SideId | 'others';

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
  c: {
    id: 'c',
    groups: [
      { name: 'Coldwater Syndicate', hue: '#2f8276', pilots: 30, lost: 6 },
      { name: 'Verdant Line', hue: '#4f7d3a', pilots: 8, lost: 1 },
    ],
    hulls: [
      { name: 'Loki', art: 'cruiser', count: 3, isk: 1.86e9 },
      { name: 'Nighthawk', art: 'battlecruiser', count: 2, isk: 1.1e9 },
      { name: 'Flycatcher', art: 'destroyer', count: 2, isk: 0.16e9 },
      { name: 'Capsule', art: 'capsule', count: 4, isk: 0.13e9 },
    ],
  },
};
const TWO_WAY: Side[] = [SIDES.a, SIDES.b];
const THREE_WAY: Side[] = [SIDES.a, SIDES.b, SIDES.c];
const GANK: Side[] = [
  {
    id: 'a',
    groups: [{ name: 'Halcyon Reach', hue: '#4b8f8c', pilots: 14, lost: 0 }],
    hulls: [],
  },
  {
    id: 'b',
    groups: [{ name: 'Lantern Guard', hue: '#9a8436', pilots: 3, lost: 3 }],
    hulls: [
      { name: 'Loki', art: 'cruiser', count: 2, isk: 1.24e9 },
      { name: 'Capsule', art: 'capsule', count: 2, isk: 0.06e9 },
      { name: 'Buzzard', art: 'frigate', count: 1, isk: 0.05e9 },
    ],
  },
];
const OTHERS_ISK = 0.11e9;
const TOP = 5;
const LIVE_READ_AT = new Date(Date.now() - 4 * 60_000);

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
  {
    hull: 'Loki',
    art: 'cruiser',
    pilot: 'Sera Quill',
    group: 'Coldwater Syndicate',
    side: 'c',
    time: '21:37',
    isk: 0.71e9,
  },
];

const DOT: Record<SideId, string> = {
  a: 'bg-kind-calendar-event',
  b: 'bg-kind-industry-job',
  c: 'bg-kind-planet-extraction',
};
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
      aria-hidden
      style={{ background: group.hue }}
      className={cx(
        'grid shrink-0 place-items-center rounded-xs font-semibold text-text',
        large ? 'size-10 text-sm' : 'size-6 text-[0.6875rem]'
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
function SideMark({ side }: { side: SideId }) {
  return (
    <span
      role="img"
      aria-label={`Side ${side.toUpperCase()}`}
      className={cx(
        'grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold text-accent-contrast',
        DOT[side]
      )}
    >
      {side.toUpperCase()}
    </span>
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

function BackToBattles() {
  return (
    <p className="text-sm stream:hidden">
      <a href="#battles" className={entityLinkClassName()}>
        ‹ All battles
      </a>
    </p>
  );
}

function Place({ when }: { when: string }) {
  return (
    <div className="min-w-0">
      <h2 className="text-xl font-semibold">
        Battle in{' '}
        <a href="#system" className={entityLinkClassName()}>
          Tama
        </a>{' '}
        <SecurityStatus security={0.3} />
      </h2>
      <p className="text-sm text-text-dim">The Citadel · {when}</p>
    </div>
  );
}

const columnsFor = (count: number) => (count > 2 ? 'xl:grid-cols-3' : 'md:grid-cols-2');

type ReportState = 'done' | 'live' | 'edited';

function Hero({
  sides,
  others,
  state,
  onEdit,
}: {
  sides: Side[];
  others: number;
  state: ReportState;
  onEdit: () => void;
}) {
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <Place
            when={
              state === 'live'
                ? 'Dec 24, 14:38 EVE time, 21 minutes so far'
                : 'Dec 22, 21:04 to 21:52 EVE time'
            }
          />
          {state === 'live' && (
            <p className="flex items-center gap-2 text-xs text-text-dim">
              <Pill tone="warning">Still going</Pill>
              <DataAgeBadge date={LIVE_READ_AT} alwaysVisible />
            </p>
          )}
          {state === 'edited' && (
            <p className="flex items-center gap-2">
              <Pill tone="warning">Sides edited</Pill>
              <span className="stream:hidden">
                <Button variant="ghost" size="sm">
                  Show original
                </Button>
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3 max-md:w-full max-md:justify-between">
          <p className="md:text-right">
            <span className={eyebrowClassName}>ISK destroyed</span>
            <span className="block text-3xl font-semibold tabular-nums">
              {isk(sum(sides.map(iskOf)) + others)}
            </span>
          </p>
          <div className="flex gap-2 stream:hidden">
            <Button variant="ghost" onClick={onEdit}>
              Edit sides
            </Button>
            <Button variant="primary">Share</Button>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-4">
        <Eyebrow>ISK lost by each side</Eyebrow>
        {others > 0 && (
          <span className="flex items-center gap-1.5 text-xs text-text-dim tabular-nums">
            <span aria-hidden className="size-2.5 rounded-full bg-line-bright" />
            Others {isk(others)}
          </span>
        )}
      </div>
      <div className="mt-1 flex h-2.5 gap-0.5 overflow-hidden rounded-xs" aria-hidden>
        {sides
          .filter((side) => iskOf(side) > 0)
          .map((side) => (
            <span
              key={side.id}
              className={cx(DOT[side.id], 'min-w-1')}
              style={{ flexGrow: iskOf(side) }}
            />
          ))}
        {others > 0 && <span className="min-w-1 bg-line-bright" style={{ flexGrow: others }} />}
      </div>
      <ul
        className={cx('mt-2 grid gap-x-6 gap-y-1 text-sm tabular-nums', columnsFor(sides.length))}
      >
        {sides.map((side) => (
          <li key={side.id} className="flex min-w-0 items-center gap-2">
            <SideMark side={side.id} />
            <span className="truncate max-md:flex-1">{side.groups[0]!.name}</span>
            <b className="shrink-0 font-semibold">
              {iskOf(side) === 0 ? 'No losses' : isk(iskOf(side))}
            </b>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function SidePanel({ side, narrow, most }: { side: Side; narrow: boolean; most: number }) {
  const lead = side.groups[0]!;
  const ships = shipsOf(side);
  const pods = podsOf(side);
  const hiddenOnStream = side.hulls.length - 3;
  return (
    <Panel>
      <div className="flex items-center gap-3">
        <Logo group={lead} large />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-base font-semibold">
            <SideMark side={side.id} />
            <a href="#alliance" className={entityLinkClassName('truncate')}>
              {lead.name}
            </a>
          </p>
          <p className="truncate text-sm text-text-dim">
            {pilotsOf(side)} pilots<span className="stream:hidden"> seen</span>
            {side.groups.length > 1 && (
              <span className="hidden stream:inline">
                {' '}
                with {side.groups[1]!.name}
                {side.groups.length > 2 && ` +${side.groups.length - 2}`}
              </span>
            )}
          </p>
        </div>
      </div>
      <div
        className={cx(
          'mt-3 grid gap-x-6 gap-y-4 border-t border-line pt-3 stream:block',
          narrow ? 'md:max-xl:grid-cols-2' : 'xl:grid-cols-2'
        )}
      >
        <section className="stream:hidden">
          <Eyebrow>Who was there</Eyebrow>
          <ul className="divide-y divide-line text-sm">
            {side.groups.slice(0, TOP).map((group) => (
              <li key={group.name} className="flex h-9 items-center gap-2">
                <Logo group={group} />
                <a href="#alliance" className={entityLinkClassName('min-w-0 flex-1 truncate')}>
                  {group.name}
                </a>
                <span className="shrink-0 text-xs text-text-dim tabular-nums">
                  {group.pilots} pilots · {group.lost} lost
                </span>
              </li>
            ))}
            {narrow &&
              Array.from({ length: most - side.groups.length }, (_, index) => (
                <li key={index} aria-hidden className="h-9 border-none! max-xl:hidden" />
              ))}
          </ul>
        </section>
        <section>
          <div className="flex items-baseline justify-between gap-2">
            <Eyebrow>
              <span className="stream:hidden">Ships lost</span>
              <span className="hidden stream:inline">Top ships lost</span>
            </Eyebrow>
            {side.hulls.length > 0 && (
              <span className="text-xs text-text-dim tabular-nums">
                {ships} ships, {pods} pods
              </span>
            )}
          </div>
          {side.hulls.length === 0 && <p className="py-1.5 text-sm text-text-dim">No losses</p>}
          <ul className="divide-y divide-line text-sm">
            {side.hulls.slice(0, TOP).map((hull, index) => (
              <li
                key={hull.name}
                className={cx('flex items-center gap-2 py-1', index > 2 && 'stream:hidden')}
              >
                <Ship art={hull.art} />
                <span className="flex min-w-0 flex-1 gap-1.5">
                  <a href="#ship" className={entityLinkClassName('truncate')}>
                    {hull.name}
                  </a>
                  <span className="shrink-0 text-text-dim">×{hull.count}</span>
                </span>
                <span className="shrink-0 tabular-nums">{isk(hull.isk)}</span>
              </li>
            ))}
          </ul>
          {side.hulls.length > TOP && (
            <span className="mt-1 block stream:hidden">
              <Button variant="ghost" size="sm">
                Show all {side.hulls.length}
              </Button>
            </span>
          )}
          {hiddenOnStream > 0 && (
            <p className="hidden pt-1 text-xs text-text-dim stream:block">
              +{hiddenOnStream} more {hiddenOnStream === 1 ? 'type' : 'types'}
            </p>
          )}
        </section>
      </div>
    </Panel>
  );
}

function Losses({ sides, others }: { sides: Side[]; others: number }) {
  const [order, setOrder] = useState<'biggest' | 'time'>('biggest');
  const shown = LOSSES.filter((loss) => sides.some((side) => side.id === loss.side)).sort((a, b) =>
    order === 'time' ? a.time.localeCompare(b.time) : b.isk - a.isk
  );
  const total = sum(sides.map((side) => shipsOf(side) + podsOf(side))) + others;
  return (
    <Panel
      title={
        <>
          <span className="stream:hidden">Losses</span>
          <span className="hidden stream:inline">Biggest losses · 3 of {total}</span>
        </>
      }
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
        {shown.map((loss, index) => (
          <li key={loss.pilot + loss.hull} className={cx(index > 2 && 'stream:hidden')}>
            <a
              href="#killmail"
              className={cx('flex w-full items-center gap-3 px-3 py-1.5', rowInteractiveClassName)}
            >
              <Ship art={loss.art} />
              <span className="min-w-0 flex-1 md:grid md:grid-cols-2 md:items-center md:gap-4">
                <span className="block truncate font-semibold">{loss.hull}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-text-dim max-md:text-xs">
                  <SideMark side={loss.side} />
                  <span className="truncate">
                    {loss.pilot} · {loss.group}
                  </span>
                </span>
              </span>
              <span
                className={cx(
                  'w-12 shrink-0 text-right text-text-dim tabular-nums',
                  order === 'biggest' && 'max-md:hidden'
                )}
              >
                {loss.time}
              </span>
              <span className="w-14 shrink-0 text-right font-semibold tabular-nums">
                {isk(loss.isk)}
              </span>
              <span className="stream:hidden">
                <RowCaret />
              </span>
            </a>
          </li>
        ))}
      </ul>
      <div className="border-t border-line p-2 stream:hidden">
        <Button variant="ghost" size="sm">
          Show all {total}
        </Button>
      </div>
    </Panel>
  );
}

const OTHER_GROUPS: (Group & { note: string })[] = [
  { name: 'Dusk Cartography', hue: '#4d5a6b', pilots: 2, lost: 1, note: 'Too few to be a side' },
  {
    name: 'Quiet Harbor Salvage',
    hue: '#5b6b4d',
    pilots: 1,
    lost: 0,
    note: 'Too few to be a side',
  },
];

function EditSides({
  sides,
  moved,
  onClose,
}: {
  sides: Side[];
  moved?: [string, Place];
  onClose: () => void;
}) {
  const rows: (Group & { from: Place; note?: string })[] = [
    ...OTHER_GROUPS.map((group) => ({ ...group, from: 'others' as const })),
    ...sides.flatMap((side) => side.groups.map((group) => ({ ...group, from: side.id }))),
  ];
  const original = new Map<string, Place>(rows.map((row) => [row.name, row.from]));
  const [picks, setPicks] = useState(() => new Map(moved ? [...original, moved] : original));
  const [ids, setIds] = useState<SideId[]>(sides.map((side) => side.id));
  const changed = rows.some((row) => picks.get(row.name) !== row.from);
  const leadOf = (id: SideId) =>
    rows.filter((row) => picks.get(row.name) === id).sort((a, b) => b.pilots - a.pilots)[0]?.name;
  const reset = () => {
    setPicks(original);
    setIds(sides.map((side) => side.id));
  };
  const toggleThird = () => {
    if (!ids.includes('c')) return setIds([...ids, 'c']);
    setIds(ids.filter((id) => id !== 'c'));
    setPicks(new Map([...picks].map(([name, on]) => [name, on === 'c' ? 'others' : on])));
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit sides"
      placement="medium"
      sheetOnPhone
      dirty={changed}
      footer={
        <div className="flex w-full justify-between gap-2">
          <Button variant="ghost" disabled={!changed} onClick={reset}>
            Reset
          </Button>
          <Button variant="primary" onClick={onClose}>
            Apply
          </Button>
        </div>
      }
    >
      <p className="text-sm text-text-dim">
        Changes your view and any link you share from here. Nobody else&apos;s report changes.
      </p>
      <div className="my-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-2 text-sm">
        {ids.map((id) => (
          <span key={id} className="flex min-w-0 items-center gap-2">
            <SideMark side={id} />
            <span className="truncate">{leadOf(id) ?? 'Nobody yet'}</span>
          </span>
        ))}
        <span className="md:ml-auto">
          <Button variant="ghost" size="sm" onClick={toggleThird}>
            {ids.includes('c') ? 'Remove side C' : 'Add a third side'}
          </Button>
        </span>
      </div>
      <ul className="divide-y divide-line text-sm">
        {rows.map((row) => (
          <li key={row.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
            <Logo group={row} />
            <span className="min-w-0 flex-1 max-md:basis-[80%]">
              <span className="flex items-center gap-2">
                <span className="truncate">{row.name}</span>
                {picks.get(row.name) !== row.from && <Pill tone="accent">Moved</Pill>}
              </span>
              <span className="block text-xs text-text-dim">
                {row.pilots} {row.pilots === 1 ? 'pilot' : 'pilots'}
                {row.note ? ` · ${row.note}` : ''}
              </span>
            </span>
            <SegmentedControl
              label={`Side for ${row.name}`}
              className="max-md:w-full md:!w-64"
              fill
              size="sm"
              value={picks.get(row.name)!}
              onChange={(on: Place) => setPicks(new Map(picks).set(row.name, on))}
              options={[
                ...ids.map((id) => ({ value: id as Place, label: id.toUpperCase() })),
                { value: 'others' as const, label: 'Others' },
              ]}
            />
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function Report({
  sides = TWO_WAY,
  state = 'done',
  others = OTHERS_ISK,
  editing = false,
  moved,
}: {
  sides?: Side[];
  state?: ReportState;
  others?: number;
  editing?: boolean;
  moved?: [string, Place];
}) {
  const [open, setOpen] = useState(editing);
  const most = Math.max(...sides.map((side) => side.groups.length));
  return (
    <Travel>
      <div className="space-y-3 stream:space-y-2">
        <BackToBattles />
        <Hero sides={sides} others={others} state={state} onEdit={() => setOpen(true)} />
        <div className={cx('grid gap-3 stream:gap-2', columnsFor(sides.length))}>
          {sides.map((side) => (
            <SidePanel key={side.id} side={side} narrow={sides.length > 2} most={most} />
          ))}
        </div>
        <p className="text-xs text-text-dim stream:hidden">
          Sides worked out from who shot whom
          {others > 0 && ' · 2 small corporations are in Others'}
        </p>
        {state !== 'live' && <Losses sides={sides} others={others > 0 ? 1 : 0} />}
      </div>
      {open && <EditSides sides={sides} moved={moved} onClose={() => setOpen(false)} />}
    </Travel>
  );
}

function NoReport({ children }: { children: ReactNode }) {
  return (
    <Travel>
      <div className="space-y-3">
        <BackToBattles />
        <Panel>
          <Place when="Dec 22, 21:04 EVE time" />
        </Panel>
        {children}
      </div>
    </Travel>
  );
}

const BATTLES = [
  {
    system: 'Tama',
    sec: 0.3,
    region: 'The Citadel',
    when: 'Dec 22, 21:04',
    sides: ['Northwind Compact +2', 'Ironwake Pact +2', 'Coldwater Syndicate +1'],
    pilots: 223,
    ships: 42,
    isk: 23.95e9,
    live: false,
  },
  {
    system: 'Ahbazon',
    sec: 0.4,
    region: 'Genesis',
    when: 'Dec 24, 14:38',
    sides: ['Lantern Guard', 'Coldwater Syndicate +1'],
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
    sides: ['Halcyon Reach', 'Sable Meridian'],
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
    sides: ['Ember Tide Collective +3', 'Ironwake Pact'],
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
      <SearchInput
        aria-label="Find a battle"
        placeholder="Paste a killmail link, or type a system"
        className="w-full md:max-w-md"
      />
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
              <a
                href="#battle"
                className={cx(
                  'flex w-full items-center gap-3 px-3 py-2.5',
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
                      {battle.region} · {battle.when} EVE time
                    </span>
                  </span>
                  <span className="block min-w-0 max-md:my-1">
                    {battle.sides.map((name, index) => (
                      <span key={name} className="max-md:block">
                        {index > 0 && <span className="text-text-dim max-md:hidden"> · </span>}
                        {name}
                      </span>
                    ))}
                  </span>
                  <span className="block text-xs text-text-dim tabular-nums md:text-right">
                    {battle.pilots} pilots · {battle.ships} ships lost
                  </span>
                </span>
                <span className="w-20 shrink-0 text-right font-semibold tabular-nums">
                  {isk(battle.isk)} ISK
                </span>
                <RowCaret />
              </a>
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
export const EditingSides: Story = {
  render: () => <Report editing moved={['Lantern Guard', 'others']} />,
};
export const ThreeWay: Story = { render: () => <Report sides={THREE_WAY} /> };
export const EditingThreeSides: Story = {
  render: () => <Report sides={THREE_WAY} editing moved={['Lantern Guard', 'c']} />,
};
export const Edited: Story = { render: () => <Report state="edited" /> };
export const StillGoing: Story = {
  render: () => <Report sides={GANK} state="live" others={0} />,
};
export const Loading: Story = {
  render: () => (
    <NoReport>
      <Panel>
        <Spinner block="panel" showLabel label="Loading the battle" />
      </Panel>
    </NoReport>
  ),
};
export const NotFound: Story = {
  render: () => (
    <NoReport>
      <EmptyState
        title="No fight found here"
        hint="No player kills in Tama around this time. New kills can take up to 15 minutes to show."
        action={<Button variant="ghost">See all battles</Button>}
      />
    </NoReport>
  ),
};
export const List: Story = { render: () => <BattleList /> };
