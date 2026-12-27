import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IncompleteNotice, SegmentedControl, Spinner, TypeIcon } from '@/components/ui';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { countTopKills, type TopCount } from '@/engine/route/topKills';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { useAsyncLoad, useKeptLoad } from '@/lib/useAsyncLoad';
import type { SystemTopLists } from '@/lib/zkillboardSystemStats';
import { loadItemKind } from '@/sde/itemKind';
import { loadTypes } from '@/sde/loadSde';
import { ItemInfoLink } from '../EntityLink';
import { OrgLink, OrgLogo } from '../OrgIdentity';
import { InfoSection } from './InfoSection';
import type { SystemKills, SystemKillsLoad } from './useSystemKills';
import { nameTopKills, TOP_ROWS } from './nameTopKills';
import { ZkillGate } from './ZkillGate';

const TOP_WINDOWS = ['1h', '24h', '7d'] as const;
type TopWindow = (typeof TOP_WINDOWS)[number];
const WINDOW_MS = { '1h': HOUR_MS, '24h': DAY_MS };

async function namedShips(entries: readonly TopCount[]) {
  const [types, kinds] = await Promise.all([
    loadTypes(),
    Promise.all(entries.map((entry) => loadItemKind(entry.id))),
  ]);
  return entries
    .filter((_, i) => kinds[i] === 'ship')
    .slice(0, TOP_ROWS)
    .map((entry) => ({ ...entry, name: types[String(entry.id)]?.name ?? '' }));
}

function TopList<E extends TopCount>({
  title,
  entries,
  children,
}: {
  title: string;
  entries: readonly E[];
  children: (entry: E) => ReactNode;
}) {
  const { t } = useTranslation();
  if (entries.length === 0) return null;
  return (
    <div>
      <Eyebrow as="h4" className="mb-1">
        {title}
      </Eyebrow>
      <ol>
        {entries.slice(0, TOP_ROWS).map((entry) => (
          <li
            key={entry.id}
            className="flex items-center justify-between gap-3 border-t border-line py-1.5 text-sm first:border-t-0"
          >
            <span className="flex min-h-6 min-w-0 items-center gap-2 [overflow-wrap:anywhere]">
              {children(entry)}
            </span>
            <span className="shrink-0 text-xs text-text-dim tabular-nums">
              {t('placeInfo.system.shipKillsShort', { count: entry.kills })}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Columns({
  ships: counted,
  corporations,
  locations,
}: Omit<SystemTopLists, 'ships'> & { ships: readonly TopCount[] }) {
  const { t } = useTranslation();
  const load = useCallback(() => namedShips(counted), [counted]);
  const ships = useAsyncLoad(load).data;
  if (ships?.length === 0 && corporations.length === 0 && locations.length === 0) {
    return <p className="text-sm text-text-dim">{t('placeInfo.system.top.none')}</p>;
  }
  return (
    <div className="grid items-start gap-x-8 gap-y-4 md:grid-cols-3">
      {ships ? (
        <TopList title={t('placeInfo.system.top.ships')} entries={ships}>
          {({ id, name }) => (
            <>
              <TypeIcon typeId={id} size={64} className="size-6 shrink-0" />
              <ItemInfoLink typeId={id}>{name}</ItemInfoLink>
            </>
          )}
        </TopList>
      ) : (
        <div />
      )}
      <TopList title={t('placeInfo.system.top.corporations')} entries={corporations}>
        {({ id, name }) => (
          <>
            <OrgLogo kind="corporation" id={id} size="md" />
            <OrgLink kind="corporation" id={id}>
              {name}
            </OrgLink>
          </>
        )}
      </TopList>
      <TopList title={t('placeInfo.system.top.locations')} entries={locations}>
        {({ name }) => name}
      </TopList>
    </div>
  );
}

function DayColumns({ day, windowMs }: { day: SystemKills; windowMs: number }) {
  const { t } = useTranslation();
  const { kills, readAt, capped } = day;
  const load = useCallback(
    () => nameTopKills(countTopKills(kills, readAt, windowMs)),
    [kills, readAt, windowMs]
  );
  const top = useKeptLoad(useAsyncLoad(load));
  if (!top.data) return <Spinner size="sm" showLabel label={t('placeInfo.system.loadingKills')} />;
  const cut = capped && kills.every((kill) => readAt - kill.time < windowMs);
  return (
    <>
      {cut && <IncompleteNotice className="mb-2" />}
      <Columns {...top.data} />
    </>
  );
}

export function TopListsSection({ week, day }: { week: SystemTopLists; day: SystemKillsLoad }) {
  const { t } = useTranslation();
  const [timeWindow, setTimeWindow] = useState<TopWindow>('7d');
  return (
    <InfoSection
      title={t('placeInfo.system.top.title')}
      meta={
        <SegmentedControl
          label={t('placeInfo.system.top.windowLabel')}
          size="sm"
          uppercase={false}
          options={TOP_WINDOWS.map((value) => ({
            value,
            label: t(`placeInfo.system.top.window.${value}`),
          }))}
          value={timeWindow}
          onChange={setTimeWindow}
        />
      }
    >
      <div className="md:min-h-52">
        {timeWindow === '7d' ? (
          <Columns {...week} />
        ) : (
          <ZkillGate load={day}>
            {(value) => <DayColumns day={value} windowMs={WINDOW_MS[timeWindow]} />}
          </ZkillGate>
        )}
      </div>
    </InfoSection>
  );
}
