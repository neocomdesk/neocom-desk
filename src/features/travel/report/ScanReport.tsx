import { useCallback, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailedState } from '@/components/ui';
import { shipPlaces, threatHulls } from '@/engine/pilotList/dscanThreats';
import { SCAN_STALE_MS } from '@/engine/pilotList/dscanDanger';
import { withoutFleetNames, withoutFleetShips } from '@/engine/pilotList/fleetPaste';
import { spaceOfSystem } from '@/engine/pilotList/grouping';
import { newArrivals } from '@/engine/pilotList/localDiff';
import { leftNames } from '@/engine/pilotList/localReport';
import { compareScans, type ScanRecordRow } from '@/engine/pilotList/scanCompare';
import { useCharacterShipTypeId } from '@/features/character/ship';
import { formatDistanceKm } from '@/engine/pilotList/formatDistanceKm';
import { nearLabel } from '@/engine/pilotList/scanSystem';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { SHIP_CATEGORY_ID } from '@/sde/categories';
import { useTicker } from '@/lib/ticker';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { useManualShip } from '../ownShip';
import { PilotListView } from '../PilotListView';
import { reportPilots, useLocalRead } from '../useLocalRead';
import { useHereSpace } from '../useHereSpace';
import { AddPrompt } from './AddPrompt';
import { AllShips } from './AllShips';
import { commsLine } from './comms';
import { ReportHeader } from './ReportHeader';
import type { LocalHalf, ScanHalf, SystemFix } from './reportStore';
import { hullCounts, useShipData } from './shipData';
import { localSince, scanSince } from './since';
import { buildFacts } from './summary';
import { SummaryPanel } from './SummaryPanel';
import { ThreatsPanel } from './ThreatsPanel';
import { nearPlace, pasteAge, R, voiceOf, type Audience } from './text';
import { WhoIsInLocal } from './WhoIsInLocal';
import { FOLD_ABOVE } from '@/engine/pilotList/localReport';

const AGE_TICK_MS = 5_000;

export interface ShownReport {
  local: LocalHalf | null;
  scan: ScanHalf | null;
  latest: 'local' | 'dscan' | null;
}

function reportSystem({ local, scan, latest }: ShownReport): SystemFix | null {
  if (scan?.system?.from === 'scan') return scan.system;
  const newest = latest === 'local' ? [local, scan] : [scan, local];
  return newest.find((half) => half?.system != null)?.system ?? null;
}

function useSystemEntry(systemId: number | null) {
  const loader = useCallback(
    async () => (systemId === null ? null : ((await lookupSolarSystem(systemId)) ?? null)),
    [systemId]
  );
  const load = useKeyedLoad(systemId === null ? null : String(systemId), loader);
  return load.status === 'ready' ? load.data : null;
}

export function ScanReport({
  report,
  audience,
  fleet = [],
  share = null,
}: {
  report: ShownReport;
  audience: Audience;
  fleet?: Parameters<typeof withoutFleetNames>[1];
  share?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const voice = voiceOf(audience);
  const own = audience === 'own';
  const { local, scan, latest } = report;
  const shipLoad = useShipData();
  const ships = shipLoad.data;
  const system = reportSystem(report);

  const entry = useSystemEntry(system?.systemId ?? null);
  const here = useHereSpace();
  const space = entry ? spaceOfSystem(entry) : own ? here.space : null;

  const manual = useManualShip();
  const character = useCharacterShipTypeId();
  const ownTypeId = audience === 'shared' ? null : (manual.typeId ?? character.typeId);
  const ownGroupId = ownTypeId === null ? null : (ships?.infoOf(ownTypeId)?.groupId ?? null);

  const names = useMemo(
    () => (local === null ? null : withoutFleetNames(local.paste.names, fleet)),
    [local, fleet]
  );
  const ratedSpace = own && here.current.source === 'picked' ? here.space : space;
  const read = useLocalRead(names, ratedSpace, { viewerStandings: own });
  const showHere =
    entry == null || here.current.source === 'picked' || here.current.systemId === system?.systemId;
  const pilots = local === null ? null : reportPilots(read);
  const previousNames = local?.previous ?? null;
  const arrivals = useMemo(
    () =>
      names === null || previousNames === null
        ? null
        : newArrivals(names, withoutFleetNames(previousNames, fleet)),
    [names, previousNames, fleet]
  );

  const rows = useMemo(() => {
    if (scan === null) return null;
    return withoutFleetShips(scan.paste.rows, fleet).map((i) => scan.paste.rows[i]);
  }, [scan, fleet]);
  const previousScan = scan?.previous;
  const previousRows = useMemo<ScanRecordRow[] | null | undefined>(() => {
    if (!previousScan) return previousScan;
    const asRows = previousScan.rows.map((row) => ({ ...row, typeName: '' }));
    return withoutFleetShips(asRows, fleet).map((i) => previousScan.rows[i]);
  }, [previousScan, fleet]);
  const changes = useMemo(() => {
    if (rows === null) return null;
    if (previousRows === undefined || ships === undefined) return undefined;
    if (previousRows === null) return null;
    return compareScans(
      previousRows,
      rows,
      (typeId) => ships.infoOf(typeId)?.categoryId === SHIP_CATEGORY_ID
    );
  }, [rows, previousRows, ships]);

  const now = useTicker(AGE_TICK_MS);
  const newestAt = Math.max(local?.at ?? 0, scan?.at ?? 0);
  const scanAgeMs = scan === null ? 0 : Math.max(0, now - scan.at);

  const nameOf = (typeId: number) => ships?.nameOf(typeId) ?? `#${typeId}`;
  const groupLabel = (groupId: number) =>
    t(`travel.pilot.dscan.group.${groupId}`, { defaultValue: '' });
  const systemName = entry?.name ?? null;
  const near = system?.from === 'scan' ? system.near : null;

  const ages = [
    scan === null || scan.at === 0
      ? null
      : {
          at: scan.at,
          text: [
            t(`${R}age.scanned`, { age: pasteAge(scanAgeMs, t) }),
            near === null || systemName === null
              ? ''
              : t(`${R}age.fromNear`, {
                  place: nearPlace(systemName, near),
                  distance: formatDistanceKm(near.km),
                }),
          ]
            .filter(Boolean)
            .join(' '),
        },
    local === null || local.at === 0
      ? null
      : {
          at: local.at,
          text: t(`${R}age.local`, { age: pasteAge(Math.max(0, now - local.at), t) }),
        },
  ]
    .flatMap((part) => (part === null ? [] : [part]))
    .sort((a, b) => b.at - a.at)
    .map((part) => part.text);
  if (system !== null && system.from !== 'scan' && systemName !== null) {
    ages.push(t(`${R}age.location`, { context: system.from === 'sender' ? 'shared' : voice }));
  }

  const loadingPilots =
    local !== null && names !== null && names.length > 0 && read.rows.length === 0;
  const facts = buildFacts({
    t,
    voice,
    absent: own ? undefined : 'absent',
    ships,
    rows,
    changes,
    pilots,
    loading: loadingPilots,
    failed: read.failed,
    overflow: local?.paste.overflow ?? 0,
    arrivals,
    now,
  });

  let since: string | null = null;
  if (latest === 'dscan' && changes && ships !== undefined) {
    since = scanSince(changes, nameOf, t, voice);
  } else if (latest === 'local' && arrivals !== null && pilots !== null && previousNames !== null) {
    const left = leftNames(names ?? [], withoutFleetNames(previousNames, fleet));
    since = localSince(pilots, arrivals, left, t, i18n.language);
  }

  const places =
    rows === null || ships === undefined ? null : shipPlaces(rows, ships.infoOf, ownGroupId);
  const line = (place: string | null) =>
    commsLine({
      t,
      atMs: newestAt,
      system: systemName,
      near: place,
      ships: places,
      nameOf,
      local:
        pilots === null || loadingPilots || read.failed
          ? null
          : { pilots, total: pilots.length + (local?.paste.overflow ?? 0), arrivals },
    });

  const found = pilots?.length ?? 0;
  const threats =
    rows === null || ships === undefined ? [] : threatHulls(rows, ships.infoOf, ownGroupId);

  if (shipLoad.status === 'failed') {
    return (
      <LoadFailedState
        title={t('common.loadFailed.fleetBoard')}
        onRetry={shipLoad.retry}
        className="py-10"
      />
    );
  }

  return (
    <div className="space-y-3">
      <ReportHeader
        system={systemName}
        security={entry?.security ?? null}
        age={ages.join(' · ')}
        stale={own && scan !== null && scan.at !== 0 && scanAgeMs >= SCAN_STALE_MS}
        ownShip={
          audience === 'shared'
            ? null
            : {
                manualTypeId: manual.typeId,
                autoTypeId: character.typeId,
                setTypeId: manual.setTypeId,
              }
        }
        fleet={own}
        ships={ships}
        share={share}
      />
      <SummaryPanel
        key={`${local?.id}-${scan?.id}`}
        facts={facts}
        since={since}
        comms={newestAt === 0 ? null : line(null)}
        located={near === null || systemName === null ? null : line(nearLabel(near.name))}
      />
      {scan === null ? (
        own && <AddPrompt kind="scan" />
      ) : (
        <ThreatsPanel
          threats={threats}
          pilots={pilots ?? []}
          changes={changes}
          nameOf={nameOf}
          groupLabel={groupLabel}
          shipName={ownTypeId === null || ownGroupId === null ? null : nameOf(ownTypeId)}
          voice={voice}
          now={now}
        />
      )}
      {local !== null && pilots !== null && found > FOLD_ABOVE && <WhoIsInLocal pilots={pilots} />}
      {local === null ? (
        own && <AddPrompt kind="local" />
      ) : (
        <PilotListView
          paste={local.paste}
          read={read}
          arrivals={arrivals}
          signedOut={!own}
          showHere={showHere}
          fold
        />
      )}
      {rows !== null && ships !== undefined && (
        <AllShips
          rows={rows}
          ships={ships}
          changes={changes}
          previous={
            previousRows === undefined
              ? undefined
              : previousRows &&
                hullCounts(
                  previousRows.map((row) => ({ ...row, typeName: '' })),
                  ships.infoOf
                )
          }
          trackHistory={own}
          wormholeSpace={space === 'wormhole'}
          groupLabel={groupLabel}
          voice={voice}
        />
      )}
    </div>
  );
}
