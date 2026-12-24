import { useMemo, useState, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  Panel,
  ProgressBar,
  type DataTableColumn,
  type DataTableSort,
} from '@/components/ui';
import { TableScroll } from '@/components/ui/TableScroll';
import { Ascending, Descending } from '@/components/ui/icons';
import { sortRowsBy } from '@/components/ui/dataTableSort';
import {
  capturePressure,
  isHot,
  WARZONE_SIDES,
  warRows,
  type WarRow,
  type Warzone,
} from '@/engine/factionWarfare/warzone';
import type { WarfareDoc } from '@/engine/factionWarfare/warfareDoc';
import type { FwSystemState } from '@/engine/starMap/fwNearest';
import type { StarMapModel } from '@/engine/starMap/model';
import { cx } from '@/lib/cx';
import { createNumberFormat } from '@/lib/numberLocale';
import { isStreamMode } from '@/lib/streamMode';
import { useIsPhone } from '@/lib/useIsPhone';
import { HeldHistory } from './HeldHistory';
import { Holder, MapKey, SystemName, TugBar } from './parts';
import { SystemsMap } from './SystemsMap';
import { contestedText, WAR_LAYER } from './warfareLayers';
import { unsortable, warScore } from './warViews';

const ROWS = { desktop: 10, phone: 5, stream: 8 } as const;
const WIDE = { stretch: 1.5, gap: 92 };
const TALL = { stretch: 1.05, gap: 92 };
const CAPTURED_SORT = 1000;
const FLAT_CHANGE = 0.5;
const formatChange = createNumberFormat({
  signDisplay: 'exceptZero',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function Change({ change }: { change: WarRow['change'] }) {
  const { t } = useTranslation();
  if (change === null) return <span className="text-text-dim">—</span>;
  if (change === 'captured') return <span>{t('travel.factionWarfare.captured')}</span>;
  const flat = Math.abs(change) < FLAT_CHANGE;
  const Arrow = change > 0 ? Ascending : Descending;
  return (
    <span className={cx('whitespace-nowrap tabular-nums', flat && 'text-text-dim')}>
      <span className="sm:hidden">{t('travel.factionWarfare.col.change')} </span>
      {!flat && <Arrow aria-hidden className="mr-1 inline size-[1em] text-text-dim" />}
      {flat ? '0' : formatChange(change)}
    </span>
  );
}

function warColumns(
  t: TFunction,
  { phone, onAir, changes }: { phone: boolean; onAir: boolean; changes: boolean }
): DataTableColumn<WarRow>[] {
  const columns: DataTableColumn<WarRow>[] = [
    {
      id: 'system',
      header: t('travel.col.system'),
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
      header: t('travel.factionWarfare.col.heldBy'),
      render: (r) => <Holder faction={r.faction} />,
      sortValue: (r) => r.faction,
    },
    {
      id: 'contested',
      header: t('travel.factionWarfare.col.contested'),
      align: 'right',
      render: (r) => (
        <span className="inline-flex w-32 items-center gap-2">
          <ProgressBar
            label={t('travel.factionWarfare.col.contested')}
            decorative
            tone="text"
            value={capturePressure(r)}
            className="min-w-0 flex-1"
          />
          <span className="min-w-9 text-right font-medium tabular-nums">{contestedText(r)}</span>
        </span>
      ),
      sortValue: capturePressure,
    },
  ];
  if (changes)
    columns.push({
      id: 'change',
      header: t('travel.factionWarfare.col.change'),
      align: 'right',
      render: (r) => <Change change={r.change} />,
      sortValue: (r) => (r.change === 'captured' ? CAPTURED_SORT : (r.change ?? undefined)),
    });
  if (!phone && !onAir)
    columns.push({
      id: 'position',
      header: t('travel.factionWarfare.col.position'),
      render: (r) => (
        <span className="text-text-dim">{t(`travel.factionWarfare.position.${r.position}`)}</span>
      ),
      sortValue: (r) => r.position,
    });
  return onAir ? unsortable(columns) : columns;
}

function ClosestList({
  rows,
  changes,
  selectedId,
}: {
  rows: readonly WarRow[];
  changes: boolean;
  selectedId: number | null;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const onAir = isStreamMode();
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState<DataTableSort>({ columnId: 'contested', direction: 'desc' });
  const columns = useMemo(
    () => warColumns(t, { phone, onAir, changes }),
    [t, phone, onAir, changes]
  );
  const sortValue = columns.find((c) => c.id === sort.columnId)?.sortValue;
  const sorted = useMemo(
    () => (sortValue ? sortRowsBy(rows, sortValue, sort.direction) : rows),
    [rows, sortValue, sort.direction]
  );
  const limit = onAir ? ROWS.stream : phone ? ROWS.phone : ROWS.desktop;
  const shown = sorted.filter((r, i) => all || i < limit || r.id === selectedId);
  const title = t('travel.factionWarfare.closest');
  return (
    <Panel title={title} padded={false}>
      <TableScroll className="xl:overflow-visible">
        <DataTable
          label={title}
          columns={columns}
          rows={shown}
          rowKey={(r) => r.id}
          selectedRowKey={selectedId}
          density={onAir ? 'default' : 'compact'}
          stackLayout="dense"
          mobileSort={false}
          sort={onAir ? null : sort}
          onSortChange={setSort}
        />
      </TableScroll>
      {rows.length > limit && (
        <div className="border-t border-line p-2 stream:hidden">
          <Button size="sm" onClick={() => setAll(!all)}>
            {all
              ? t('travel.factionWarfare.showFewer')
              : t('travel.factionWarfare.showAll', { total: rows.length })}
          </Button>
        </div>
      )}
    </Panel>
  );
}

function OnAirScore({
  zone,
  systems,
  age,
}: {
  zone: Warzone;
  systems: ReadonlyMap<number, FwSystemState>;
  age: ReactNode;
}) {
  const { t } = useTranslation();
  const sides = warScore(zone, systems);
  return (
    <div className="hidden space-y-2 stream:block">
      <div className="flex items-end justify-between">
        {sides.map(({ faction, color, held }, i) => (
          <p
            key={faction}
            className={cx('flex items-baseline gap-3', i === 1 && 'flex-row-reverse')}
          >
            <span className="text-3xl font-semibold tabular-nums">{held}</span>
            <span className="text-xl" style={{ color }}>
              {t(`travel.starMap.faction.${faction}`)}
            </span>
          </p>
        ))}
      </div>
      <TugBar sides={sides} className="h-3" />
      <div className="flex items-baseline justify-center gap-3 text-sm text-text-dim">
        <span>{t('travel.factionWarfare.systemsHeld')}</span>
        {age}
      </div>
    </div>
  );
}

export function WarzoneView({
  zone,
  systems,
  model,
  changes,
  days,
  historyNote,
  selectedId,
  onSelect,
  age,
}: {
  zone: Warzone;
  systems: ReadonlyMap<number, FwSystemState>;
  model: StarMapModel;
  changes: WarfareDoc['changes'];
  days: WarfareDoc['days'] | null;
  historyNote: ReactNode;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  age: ReactNode;
}) {
  const { t } = useTranslation();
  const sides = WARZONE_SIDES[zone];
  const rows = useMemo(
    () => warRows(systems, sides, model, changes),
    [systems, sides, model, changes]
  );
  const values = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const namedIds = useMemo(() => new Set(rows.filter(isHot).map((r) => r.id)), [rows]);
  return (
    <>
      <OnAirScore zone={zone} systems={systems} age={age} />
      <div className="grid grid-cols-1 gap-4 stream:min-h-0 stream:flex-1 stream:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(min-content,1fr)]">
        <ClosestList rows={rows} changes={changes !== null} selectedId={selectedId} />
        <Panel
          title={isStreamMode() ? undefined : t('travel.factionWarfare.warzoneMap')}
          padded={false}
          fill
          className="flex min-h-0 flex-col stream:order-first xl:order-first"
        >
          <SystemsMap
            model={model}
            values={values}
            namedIds={namedIds}
            layer={WAR_LAYER}
            layout={isStreamMode() ? TALL : WIDE}
            selectedId={selectedId}
            onSelect={onSelect}
            className="h-80 grow stream:h-0 stream:min-h-0 md:h-[27rem]"
          />
          <MapKey>
            {sides.map((faction) => (
              <Holder key={faction} faction={faction} />
            ))}
            <span>{t('travel.factionWarfare.ringKey')}</span>
          </MapKey>
        </Panel>
      </div>
      <div className="stream:hidden">
        {days ? <HeldHistory days={days} sides={sides} /> : historyNote}
      </div>
    </>
  );
}
