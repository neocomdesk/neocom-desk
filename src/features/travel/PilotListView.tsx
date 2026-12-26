import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataAgeBadge,
  DataTable,
  EmptyState,
  LiveNote,
  LiveStatus,
  Panel,
  SegmentedControl,
  Spinner,
  type DataTableColumn,
} from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import {
  groupOf,
  isFriendly,
  PILOT_GROUP_ORDER,
  type PilotGroupId,
} from '@/engine/pilotList/grouping';
import {
  ageTone,
  shownLastKill,
  topShips,
  windowStart,
  type KillSpace,
} from '@/engine/pilotList/killActivity';
import { CharacterLink } from '@/features/entities';
import { useTypeNames } from '@/features/character/useTypeNames';
import { SolarSystemPicker } from '@/features/route/SolarSystemPicker';
import { UseGameLocationButton } from '@/features/route/UseGameLocationButton';
import { useSystemName } from '@/features/route/useSolarSystems';
import { DAY_MS, formatAge } from '@/lib/age';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import {
  MAX_LIST_PILOTS,
  MAX_LOCAL_NAMES,
  type LocalPaste,
} from '@/engine/pilotList/parsePilotPaste';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useLocalGroupMode, type LocalGroupMode } from './localGroupMode';
import { LocalOrgGroups } from './LocalOrgGroups';
import { NewArrivalTag } from './NewArrivalTag';
import type { PilotListRow } from './pilotListData';
import { PilotAffiliation } from './PilotAffiliation';
import { PilotCard } from './PilotCard';
import { ThreatBadge } from './ThreatBadge';
import { pilotRowClass } from './threatTone';
import { StandingTag } from '@/features/character/StandingTag';
import { PilotStandingNote } from './PilotStandingNote';
import { AGE_TEXT, SPACE_TEXT, staleNoteKey } from './pilotListStyles';
import { useHereSpace, type HereSpace } from './useHereSpace';

import { FOLD_ABOVE, isFolded } from '@/engine/pilotList/localReport';
import type { LocalRead } from './useLocalRead';

const ROW_HULLS = 2;

const STANDING_COLUMN_WIDTH = 'w-40';
const COUNT_COLUMN_WIDTH = 'w-24';

function recentKills(row: PilotListRow, now: number) {
  if (row.kills.kind !== 'ready') return [];
  const since = windowStart(now);
  return row.kills.kills.filter((kill) => kill.timeMs >= since);
}

function byRecentActivity(a: PilotListRow, b: PilotListRow): number {
  const count = (row: PilotListRow) =>
    row.kills.kind === 'ready' ? row.kills.summary.recentCount : 0;
  const last = (row: PilotListRow) =>
    row.kills.kind === 'ready' ? (row.kills.kills[0]?.timeMs ?? 0) : 0;
  const unchecked = (row: PilotListRow) => Number(row.kills.kind === 'notLookedUp');
  return (
    unchecked(a) - unchecked(b) ||
    count(b) - count(a) ||
    last(b) - last(a) ||
    a.name.localeCompare(b.name)
  );
}

export function PilotListView({
  paste,
  read,
  arrivals,
  signedOut = false,
  showHere = true,
}: {
  paste: LocalPaste;
  read: LocalRead;
  arrivals: ReadonlySet<string> | null;
  signedOut?: boolean;
  showHere?: boolean;
}) {
  const { t } = useTranslation();
  const here = useHereSpace();
  const [showFriendly, setShowFriendly] = useState(false);
  const [showFolded, setShowFolded] = useState(false);
  const groupMode = useLocalGroupMode((state) => state.value);
  useHydratedStore(useLocalGroupMode);
  const isPhone = useIsPhone();
  const { rows, failed, now, space: spaceHere, threatOf, adjustedOf } = read;
  const isNew = (row: PilotListRow) => arrivals?.has(row.name) === true;

  const hullIds = useMemo(() => {
    const ids = new Set<number>();
    for (const row of rows) {
      for (const hull of topShips(
        recentKills(row, now).map((kill) => kill.ownShipTypeId),
        ROW_HULLS
      )) {
        ids.add(hull.shipTypeId);
      }
    }
    return [...ids].sort((a, b) => a - b);
  }, [rows, now]);
  const hullNames = useTypeNames(hullIds);

  const found = useMemo(() => rows.filter((row) => !row.notFound), [rows]);

  if (failed) {
    return (
      <EmptyState
        title={t('travel.pilot.list.failedTitle')}
        hint={t('travel.pilot.list.failedHint')}
      />
    );
  }

  const folded =
    found.length > FOLD_ABOVE
      ? found.filter((row) => !isFriendly(row) && !isNew(row) && isFolded(threatOf(row)))
      : [];
  const hidden = new Set(folded.map((row) => row.name));
  const strangers = found.filter((row) => !isFriendly(row) && !hidden.has(row.name));
  const friendly = found.filter(isFriendly);

  const byOrganization = groupMode === 'organization';
  const notFound = rows.filter((row) => row.notFound).map((row) => row.name);
  const checked = found.filter((row) => row.kills.kind !== 'notLookedUp');
  const unchecked = found.length - checked.length;
  const shown = checked.filter((row) => row.kills.kind !== 'skipped').length;
  const asked = rows.slice(0, MAX_LIST_PILOTS).filter((row) => !row.notFound);
  const settled = asked.filter(
    ({ kills }) =>
      kills.kind !== 'loading' && !(kills.kind === 'ready' && kills.daily === 'refreshing')
  ).length;
  const unreachable = asked.filter((row) => row.kills.kind === 'unreachable').length;

  const groups = new Map<PilotGroupId, PilotListRow[]>(PILOT_GROUP_ORDER.map((id) => [id, []]));
  for (const row of checked) {
    if (hidden.has(row.name)) continue;
    const id = groupOf(
      {
        standing: row.standing,
        ownOrganization: row.ownOrganization,
        activity: row.kills.kind === 'ready' ? row.kills.summary : null,
      },
      spaceHere
    );
    groups.get(id)?.push(row);
  }

  const wormholeSeen =
    spaceHere === 'wormhole' ||
    found.some(
      (row) => row.kills.kind === 'ready' && row.kills.summary.bySpace.wormhole.lastMs !== null
    );
  const spaces: KillSpace[] = wormholeSeen
    ? ['highsec', 'lowsec', 'nullsec', 'wormhole']
    : ['highsec', 'lowsec', 'nullsec'];

  const anyStale = found.some(
    (row) => row.kills.kind === 'ready' && row.kills.staleSinceMs !== undefined
  );

  const columns = (showAffiliation: boolean): DataTableColumn<PilotListRow>[] => [
    {
      id: 'pilot',
      header: t('travel.pilot.list.pilot'),
      sortValue: (row) => row.name.toLowerCase(),
      render: (row) => {
        const threat = threatOf(row);
        return (
          <>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              {row.characterId === null ? (
                row.name
              ) : (
                <CharacterLink id={row.characterId}>{row.name}</CharacterLink>
              )}
              {threat !== null && <ThreatBadge level={threat} solid adjusted={adjustedOf(row)} />}
              {isNew(row) && <NewArrivalTag threat={threat} />}
            </span>
            {showAffiliation && (
              <PilotAffiliation row={row} className="text-[0.6875rem] text-text-dim" />
            )}
          </>
        );
      },
    },
    ...(signedOut
      ? []
      : [
          {
            id: 'standing',
            header: t('travel.pilot.list.standing'),
            headerCellClassName: STANDING_COLUMN_WIDTH,
            sortValue: (row: PilotListRow) => row.standing?.standing,
            sortFirst: 'asc' as const,
            render: (row: PilotListRow) => <StandingCell row={row} />,
          },
        ]),
    ...spaces.map((space): DataTableColumn<PilotListRow> => ({
      id: space,
      header: t(`common.spaceOption.${space}`),
      align: 'right',
      className: 'tabular-nums',
      headerCellClassName: COUNT_COLUMN_WIDTH,
      sortValue: (row) =>
        row.kills.kind === 'ready' ? row.kills.summary.bySpace[space].count : undefined,
      render: (row) => <SpaceCell row={row} space={space} now={now} />,
    })),
    {
      id: 'flew',
      header: t('travel.pilot.list.flew'),
      phoneHidden: true,
      className: 'text-text-dim',
      render: (row) => {
        if (row.kills.kind !== 'ready') return '—';
        const hulls = topShips(
          recentKills(row, now).map((kill) => kill.ownShipTypeId),
          ROW_HULLS
        );
        return hulls.length === 0
          ? '—'
          : hulls
              .map(
                (hull) =>
                  hullNames.get(hull.shipTypeId) ?? t('common.unknownType', { id: hull.shipTypeId })
              )
              .join(', ');
      },
    },
    ...(anyStale
      ? [
          {
            id: 'asOf',
            header: t('travel.pilot.list.asOf'),
            phoneHidden: true,
            headerCellClassName: COUNT_COLUMN_WIDTH,
            render: (row: PilotListRow) => <StaleKillsBadge row={row} />,
          },
        ]
      : []),
  ];

  const flewOf = (row: PilotListRow): string | null => {
    if (row.kills.kind !== 'ready') return null;
    const hulls = topShips(
      recentKills(row, now).map((kill) => kill.ownShipTypeId),
      ROW_HULLS
    );
    return hulls.length === 0
      ? null
      : hulls
          .map(
            (hull) =>
              hullNames.get(hull.shipTypeId) ?? t('common.unknownType', { id: hull.shipTypeId })
          )
          .join(', ');
  };

  const table = (label: string, list: PilotListRow[], showAffiliation = true) => {
    const sorted = [...list].sort(byRecentActivity);
    return isPhone ? (
      <ul aria-label={label} className="space-y-2">
        {sorted.map((row) => (
          <PilotCard
            key={row.name}
            row={row}
            threat={threatOf(row)}
            adjusted={adjustedOf(row)}
            spaces={spaces}
            flew={flewOf(row)}
            isNew={isNew(row)}
          />
        ))}
      </ul>
    ) : (
      <DataTable
        label={label}
        columns={columns(showAffiliation)}
        rows={sorted}
        className="table-fixed"
        rowKey={(row) => row.name}
        rowClassName={(row) => pilotRowClass(threatOf(row), isNew(row))}
        responsive="stack"
      />
    );
  };

  const friendlySection = (list: PilotListRow[]) =>
    list.length > 0 && (
      <section className="space-y-2">
        <GroupHeading id="friendly" count={list.length} space={spaceHere} />
        <Button
          size="sm"
          aria-expanded={showFriendly}
          onClick={() => setShowFriendly((open) => !open)}
        >
          {showFriendly ? t('travel.pilot.list.friendlyHide') : t('travel.pilot.list.friendlyShow')}
        </Button>
        {showFriendly &&
          (byOrganization ? (
            <LocalOrgGroups
              rows={list}
              threatOf={threatOf}
              renderRows={(label, rows, showAffiliation) =>
                table(`${groupTitle('friendly', t, spaceHere)} · ${label}`, rows, showAffiliation)
              }
            />
          ) : (
            table(groupTitle('friendly', t, spaceHere), list)
          ))}
      </section>
    );

  const panel = (
    <Panel>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!signedOut && showHere && <HereControl here={here} />}
          <GroupModeControl value={groupMode} />
        </div>
        {arrivals !== null && arrivals.size > 0 && (
          <p className="text-xs text-text-dim">
            {t('travel.pilot.list.newSinceLastPaste', { count: arrivals.size })}
          </p>
        )}
        {settled < asked.length && (
          <p className="flex items-center gap-2 text-xs text-text-dim">
            <LiveStatus>
              {t('travel.pilot.list.progress', { done: settled, total: asked.length })}
            </LiveStatus>
            <Spinner label={t('common.loading')} />
            {t('travel.pilot.list.progress', { done: settled, total: asked.length })}
          </p>
        )}
        {settled === asked.length && unreachable > 0 && (
          <LiveNote className="text-xs text-text-dim">
            {t('travel.pilot.list.unreachableSummary', { count: unreachable })}
          </LiveNote>
        )}
        {byOrganization ? (
          <>
            <LocalOrgGroups rows={strangers} threatOf={threatOf} renderRows={table} />
            {friendlySection(friendly)}
          </>
        ) : (
          PILOT_GROUP_ORDER.map((id) => {
            const list = groups.get(id) ?? [];
            if (list.length === 0) return null;
            if (id === 'friendly') return <Fragment key={id}>{friendlySection(list)}</Fragment>;
            return (
              <section key={id} className="space-y-2">
                <GroupHeading id={id} count={list.length} space={spaceHere} />
                {table(groupTitle(id, t, spaceHere), list)}
              </section>
            );
          })
        )}
        {notFound.length > 0 && (
          <p className="text-xs text-text-dim">
            {t('travel.pilot.list.notFoundNames', {
              count: notFound.length,
              names: notFound.join(', '),
            })}
          </p>
        )}
        {byOrganization
          ? unchecked > 0 && (
              <p className="text-xs text-text-dim">
                {t('travel.pilot.list.overflowByOrganization', {
                  shown,
                  count: unchecked,
                })}
              </p>
            )
          : unchecked + paste.overflow > 0 && (
              <p className="text-xs text-text-dim">
                {t('travel.pilot.list.overflow', {
                  shown,
                  count: unchecked + paste.overflow,
                })}
              </p>
            )}
        {byOrganization && paste.overflow > 0 && (
          <p className="text-xs text-text-dim">
            {t('travel.pilot.list.overflowUnread', {
              count: paste.overflow,
              max: MAX_LOCAL_NAMES,
            })}
          </p>
        )}
      </div>
    </Panel>
  );

  if (folded.length === 0) return panel;
  const foldedLabel = t('travel.pilot.report.folded', { count: folded.length });
  return (
    <>
      {panel}
      <Disclosure
        label={foldedLabel}
        expanded={showFolded}
        onToggle={() => setShowFolded((open) => !open)}
      >
        <div className="p-3">
          {byOrganization ? (
            <LocalOrgGroups rows={folded} threatOf={threatOf} renderRows={table} />
          ) : (
            table(foldedLabel, folded)
          )}
        </div>
      </Disclosure>
    </>
  );
}

function GroupModeControl({ value }: { value: LocalGroupMode }) {
  const { t } = useTranslation();
  const label = t('travel.pilot.list.groupBy');
  const setMode = useLocalGroupMode((state) => state.setValue);
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="text-xs text-text-dim">
        {label}
      </span>
      <SegmentedControl
        label={label}
        size="sm"
        value={value}
        onChange={(mode) => void setMode(mode)}
        options={[
          { value: 'kills', label: t('travel.pilot.list.groupByKills') },
          { value: 'organization', label: t('travel.pilot.list.groupByOrganization') },
        ]}
      />
    </span>
  );
}

type T = (key: string, opts?: Record<string, unknown>) => string;

function groupTitle(id: PilotGroupId, t: T, space: KillSpace | null): string {
  return t(`travel.pilot.list.group.${id}`, {
    space: space === null ? '' : t(`common.spaceOption.${space}`).toLowerCase(),
  });
}

function GroupHeading({
  id,
  count,
  space,
}: {
  id: PilotGroupId;
  count: number;
  space: KillSpace | null;
}) {
  const { t } = useTranslation();
  return (
    <h3 className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold tracking-widest text-text uppercase">
      {groupTitle(id, t, space)}
      <span className="font-normal tracking-normal text-text-dim normal-case">
        {t('travel.pilot.list.groupCount', { count })}
        {id === 'friendly' && ` · ${t('travel.pilot.list.friendlyNote')}`}
      </span>
    </h3>
  );
}

function HereControl({ here }: { here: HereSpace }) {
  const { t } = useTranslation();
  const { current, space } = here;
  const name = useSystemName(current.systemId);
  const source =
    current.source === 'picked'
      ? t('travel.pilot.list.hereSetByYou')
      : current.source === 'default'
        ? t('travel.pilot.list.hereDefault')
        : null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-text-dim">
      <span>
        {t(
          current.source === 'picked' || current.visitor
            ? 'travel.pilot.list.hereLabelPicked'
            : 'travel.pilot.list.hereLabel'
        )}
      </span>
      <SolarSystemPicker
        value={current.systemId}
        onChange={(systemId) => current.pick(systemId)}
        showSecurity
        ariaLabel={t('travel.pilot.list.hereChange', { system: name ?? '' })}
        triggerLabel={
          current.systemId === null ? (
            t('travel.pilot.list.hereUnset')
          ) : (
            <>
              {name ?? '…'}
              {space !== null && (
                <span className={cx('ml-1.5', SPACE_TEXT[space])}>
                  {t(`common.spaceOption.${space}`)}
                </span>
              )}
              {source !== null && <span className="ml-1.5 text-text-dim">{source}</span>}
            </>
          )
        }
        hint={t(current.visitor ? 'jumpRange.visitorHint' : 'travel.pilot.list.hereHint')}
        footer={(close) =>
          current.source === 'picked' && (
            <UseGameLocationButton
              onReset={current.clearPick}
              close={close}
              label={current.visitor ? t('jumpRange.useDefault') : undefined}
            />
          )
        }
      />
    </div>
  );
}

function StandingCell({ row }: { row: PilotListRow }) {
  const { t } = useTranslation();
  const own = row.ownOrganization;
  const standing = row.standing;
  if (own === null && standing === null) {
    return <span className="text-text-dim">{t('travel.pilot.list.noContact')}</span>;
  }
  return (
    <span className="block space-y-0.5">
      {own !== null && (
        <span className="block text-text-dim">{t(`travel.pilot.list.own.${own}`)}</span>
      )}
      {standing !== null && (
        <span className="flex items-center gap-1.5">
          <StandingTag standing={standing} />
          <PilotStandingNote standing={standing} className="text-[0.6875rem] text-text-dim" />
        </span>
      )}
    </span>
  );
}

function StaleKillsBadge({ row }: { row: PilotListRow }) {
  const { t } = useTranslation();
  if (row.kills.kind !== 'ready' || row.kills.staleSinceMs === undefined) return null;
  return (
    <DataAgeBadge
      date={new Date(row.kills.staleSinceMs)}
      alwaysVisible
      note={t(staleNoteKey(row.kills.daily))}
    />
  );
}

function SpaceCell({ row, space, now }: { row: PilotListRow; space: KillSpace; now: number }) {
  const { t } = useTranslation();
  if (row.kills.kind === 'loading') {
    return <span className="text-text-dim">{t('travel.pilot.list.stateLoading')}</span>;
  }
  if (row.kills.kind === 'unreachable') {
    return <span className="text-text-dim">—</span>;
  }
  if (row.kills.kind === 'notLookedUp') {
    return (
      <span className="text-[0.6875rem] text-text-dim">
        {t('travel.pilot.list.stateNotLookedUp')}
      </span>
    );
  }
  if (row.kills.kind === 'skipped') return <span className="text-text-dim">—</span>;
  const { count } = row.kills.summary.bySpace[space];
  const lastMs = shownLastKill(row.kills.summary.bySpace[space].lastMs, now);
  const byDay = row.kills.daily !== undefined;
  const tone = byDay && lastMs !== null ? 'week' : ageTone(lastMs, now);
  const ageMs = now - (lastMs ?? now);
  return (
    <span className="block leading-tight">
      <span className={cx('block font-semibold', count > 0 ? SPACE_TEXT[space] : 'text-text-dim')}>
        {count}
      </span>
      <span className={cx('block text-[0.6875rem]', AGE_TEXT[tone])}>
        {lastMs === null ? '—' : formatAge(byDay ? Math.max(ageMs, DAY_MS) : ageMs, t)}
      </span>
    </span>
  );
}
