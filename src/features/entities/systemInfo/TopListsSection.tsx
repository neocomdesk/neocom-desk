import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TypeIcon } from '@/components/ui';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import type { SystemTopEntry, SystemTopLists } from '@/lib/zkillboardSystemStats';
import { loadItemKind } from '@/sde/itemKind';
import { ItemInfoLink } from '../EntityLink';
import { OrgLink, OrgLogo, type OrgKind } from '../OrgIdentity';
import { InfoSection } from './InfoSection';

const ROWS_SHOWN = 5;

async function onlyShips(entries: readonly SystemTopEntry[]): Promise<SystemTopEntry[]> {
  const kinds = await Promise.all(entries.map((entry) => loadItemKind(entry.id)));
  return entries.filter((_, i) => kinds[i] === 'ship');
}

function TopList({
  title,
  entries,
  children,
}: {
  title: string;
  entries: readonly SystemTopEntry[];
  children: (entry: SystemTopEntry) => ReactNode;
}) {
  const { t } = useTranslation();
  if (entries.length === 0) return null;
  return (
    <InfoSection title={title} meta={t('placeInfo.system.top.window')}>
      <ol>
        {entries.slice(0, ROWS_SHOWN).map((entry) => (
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
    </InfoSection>
  );
}

function OrgRow({ kind, entry }: { kind: OrgKind; entry: SystemTopEntry }) {
  return (
    <>
      <OrgLogo kind={kind} id={entry.id} size="md" />
      <OrgLink kind={kind} id={entry.id}>
        {entry.name}
      </OrgLink>
    </>
  );
}

export function TopListsSection({ lists }: { lists: SystemTopLists }) {
  const { t } = useTranslation();
  const load = useCallback(() => onlyShips(lists.ships), [lists.ships]);
  const ships = useAsyncLoad(load).data;
  const shown = [ships ?? lists.ships, lists.corporations, lists.alliances, lists.locations];
  if (shown.every((entries) => entries.length === 0)) return null;
  return (
    <div className="grid items-start gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-4">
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
      <TopList title={t('placeInfo.system.top.corporations')} entries={lists.corporations}>
        {(entry) => <OrgRow kind="corporation" entry={entry} />}
      </TopList>
      <TopList title={t('placeInfo.system.top.alliances')} entries={lists.alliances}>
        {(entry) => <OrgRow kind="alliance" entry={entry} />}
      </TopList>
      <TopList title={t('placeInfo.system.top.locations')} entries={lists.locations}>
        {({ name }) => name}
      </TopList>
    </div>
  );
}
