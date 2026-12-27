import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IncompleteNotice, SegmentedControl, TypeIcon } from '@/components/ui';
import { Eyebrow } from '@/components/ui/Eyebrow';
import type { TopCount } from '@/engine/route/topKills';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import type { SystemTopLists } from '@/lib/zkillboardSystemStats';
import { loadItemKind } from '@/sde/itemKind';
import { loadTypes } from '@/sde/loadSde';
import { ItemInfoLink } from '../EntityLink';
import { OrgLink, OrgLogo } from '../OrgIdentity';
import { InfoSection } from './InfoSection';
import type { SystemKillsLoad } from './useSystemKills';
import {
  TOP_ROWS,
  TOP_WINDOWS,
  useTopKills,
  type TopKillLists,
  type TopWindow,
} from './useTopKills';
import { ZkillGate } from './ZkillGate';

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
}: Pick<TopKillLists, 'ships' | 'corporations' | 'locations'>) {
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

export function TopListsSection({
  systemId,
  week,
  day,
}: {
  systemId: number;
  week: SystemTopLists;
  day: SystemKillsLoad;
}) {
  const { t } = useTranslation();
  const [window, setWindow] = useState<TopWindow>('7d');
  const load = useTopKills(systemId, window, week, day);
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
          value={window}
          onChange={setWindow}
        />
      }
    >
      <ZkillGate load={load}>
        {({ capped, ...lists }) => (
          <>
            {capped && <IncompleteNotice className="mb-2" />}
            <Columns {...lists} />
          </>
        )}
      </ZkillGate>
    </InfoSection>
  );
}
