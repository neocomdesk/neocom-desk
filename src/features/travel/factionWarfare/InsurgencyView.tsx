import { useMemo, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { DataTable, Panel, ProgressBar, type DataTableColumn } from '@/components/ui';
import { TableScroll } from '@/components/ui/TableScroll';
import {
  insurgencyRace,
  type Insurgency,
  type InsurgencySystem,
  type PirateFaction,
} from '@/engine/factionWarfare/warfareDoc';
import type { StarMapModel } from '@/engine/starMap/model';
import { isStreamMode } from '@/lib/streamMode';
import { useIsPhone } from '@/lib/useIsPhone';
import { MapKey, SystemName } from './parts';
import { SystemsMap } from './SystemsMap';
import { INSURGENCY_LAYER } from './warfareLayers';
import { unsortable } from './warViews';

const ON_AIR_ROWS = 13;

const WIDE = { stretch: 1.5, gap: 210 };
const TALL = { stretch: 0.95, gap: 210 };

interface InsurgencyRow extends InsurgencySystem {
  name: string;
  security: number;
  region: string;
  base: boolean;
}

type Tone = 'danger' | 'accent';

function Level({
  label,
  level,
  percent,
  tone,
}: {
  label: string;
  level: number;
  percent: number;
  tone: Tone;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex w-full items-center gap-2 sm:w-36 stream:w-44">
      <span className="w-24 text-text-dim sm:hidden">{label}</span>
      <ProgressBar
        label={label}
        decorative
        value={percent}
        tone={tone}
        className="min-w-0 flex-1"
      />
      <span className="shrink-0 text-right tabular-nums">
        {t('travel.factionWarfare.level', { level })}
      </span>
    </span>
  );
}

function insurgencyColumns(
  t: TFunction,
  { phone, onAir }: { phone: boolean; onAir: boolean }
): DataTableColumn<InsurgencyRow>[] {
  const corruption = (r: InsurgencyRow) => (
    <Level
      label={t('travel.factionWarfare.col.corruption')}
      level={r.corruption}
      percent={r.corruptionPercent}
      tone="danger"
    />
  );
  const suppression = (r: InsurgencyRow) => (
    <Level
      label={t('travel.factionWarfare.col.suppression')}
      level={r.suppression}
      percent={r.suppressionPercent}
      tone="accent"
    />
  );
  const system: DataTableColumn<InsurgencyRow> = {
    id: 'system',
    header: t('travel.col.system'),
    primary: true,
    render: (r) => (
      <span className="flex items-baseline gap-2">
        <SystemName {...r} />
        <span className="text-xs text-text-dim stream:hidden">{r.region}</span>
        {r.base && (
          <span className="text-xs font-semibold text-danger">
            {t('travel.factionWarfare.base')}
          </span>
        )}
      </span>
    ),
    sortValue: (r) => r.name,
  };
  if (phone)
    return [
      system,
      {
        id: 'corruption',
        header: t('travel.factionWarfare.col.corruption'),
        render: (r) => (
          <span className="block w-[19rem] max-w-full space-y-1">
            {corruption(r)}
            {suppression(r)}
          </span>
        ),
        sortValue: (r) => r.corruptionPercent,
      },
    ];
  const columns: DataTableColumn<InsurgencyRow>[] = [
    system,
    {
      id: 'corruption',
      header: t('travel.factionWarfare.col.corruption'),
      render: corruption,
      sortValue: (r) => r.corruptionPercent,
    },
    {
      id: 'suppression',
      header: t('travel.factionWarfare.col.suppression'),
      render: suppression,
      sortValue: (r) => r.suppressionPercent,
    },
  ];
  return onAir ? unsortable(columns) : columns;
}

function Race({
  label,
  value,
  max,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  tone: Tone;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 stream:flex-wrap stream:gap-y-2">
      <p className="w-40 shrink-0 text-sm text-text-dim stream:w-full stream:text-base">{label}</p>
      <ProgressBar
        label={label}
        value={value}
        max={max}
        tone={tone}
        size="md"
        className="min-w-0 flex-1 stream:order-last stream:basis-full"
      />
      <p className="shrink-0 text-sm tabular-nums stream:text-xl">
        <span className="font-semibold stream:text-3xl">{value}</span>
        <span className="text-text-dim">
          {' '}
          {t('travel.factionWarfare.ofNeeded', { needed: max })}
        </span>
      </p>
    </div>
  );
}

export function InsurgencyView({
  pirate,
  insurgency,
  model,
  selectedId,
  onSelect,
  age,
}: {
  pirate: PirateFaction;
  insurgency: Insurgency;
  model: StarMapModel;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  age: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const onAir = isStreamMode();
  const race = insurgencyRace(insurgency);
  const { systems, baseSystemId } = insurgency;
  const rows = useMemo(
    () =>
      systems
        .flatMap((s) => {
          const at = model.byId.get(s.id);
          return at
            ? [
                {
                  ...s,
                  name: at.name,
                  security: at.security,
                  region: model.regionName(at.regionId),
                  base: s.id === baseSystemId,
                },
              ]
            : [];
        })
        .sort((a, b) => b.corruptionPercent - a.corruptionPercent),
    [systems, baseSystemId, model]
  );
  const values = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const namedIds = useMemo(() => new Set(values.keys()), [values]);
  const columns = useMemo(() => insurgencyColumns(t, { phone, onAir }), [t, phone, onAir]);
  const listTitle = t('travel.factionWarfare.insurgencySystems');
  return (
    <>
      <div className="hidden items-baseline gap-3 stream:flex">
        <h2 className="text-xl font-semibold">
          {t('travel.factionWarfare.insurgencyTitle', {
            pirate: t(`travel.factionWarfare.pirate.${pirate}`),
          })}
        </h2>
        {age}
      </div>
      <Panel title={t('travel.factionWarfare.race')} className="stream:shrink-0">
        <div className="grid gap-x-8 gap-y-3 stream:grid-cols-2 md:grid-cols-2">
          <Race
            label={t('travel.factionWarfare.pirates')}
            value={race.corrupted}
            max={insurgency.corruptionNeeded}
            tone="danger"
          />
          <Race
            label={t('travel.factionWarfare.empires')}
            value={race.suppressed}
            max={insurgency.suppressionNeeded}
            tone="accent"
          />
        </div>
      </Panel>
      <div className="grid grid-cols-1 gap-4 stream:min-h-0 stream:flex-1 stream:grid-cols-[2fr_3fr] xl:grid-cols-[minmax(0,1fr)_minmax(min-content,1fr)]">
        <Panel
          title={listTitle}
          meta={onAir && rows.length > ON_AIR_ROWS && `${ON_AIR_ROWS} / ${rows.length}`}
          padded={false}
        >
          <TableScroll className="xl:overflow-visible">
            <DataTable
              label={listTitle}
              columns={columns}
              rows={onAir ? rows.slice(0, ON_AIR_ROWS) : rows}
              rowKey={(r) => r.id}
              selectedRowKey={selectedId}
              density="compact"
              stackLayout="dense"
              mobileSort={false}
              defaultSort={onAir ? undefined : { columnId: 'corruption', direction: 'desc' }}
            />
          </TableScroll>
        </Panel>
        <Panel
          title={t('travel.factionWarfare.insurgencyMap')}
          padded={false}
          fill
          className="flex min-h-0 flex-col stream:order-first xl:order-first"
        >
          <SystemsMap
            model={model}
            values={values}
            namedIds={namedIds}
            layer={INSURGENCY_LAYER}
            layout={onAir ? TALL : WIDE}
            selectedId={selectedId}
            onSelect={onSelect}
            className="h-80 grow stream:h-0 stream:min-h-0"
          />
          <MapKey>
            <span>
              {t('travel.factionWarfare.baseIn', {
                system: model.byId.get(baseSystemId)?.name ?? '',
              })}
            </span>
            <span>{t('travel.factionWarfare.corruptionKey')}</span>
            <span>{t('travel.factionWarfare.suppressionKey')}</span>
          </MapKey>
        </Panel>
      </div>
    </>
  );
}
