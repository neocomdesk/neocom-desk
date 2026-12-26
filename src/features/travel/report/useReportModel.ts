import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { SCAN_STALE_MS } from '@/engine/pilotList/dscanDanger';
import { isHazardRow, isShipRow, shipPlaces, threatHulls } from '@/engine/pilotList/dscanThreats';
import {
  splitFleetShips,
  withoutFleetNames,
  withoutRows,
  type FleetMember,
} from '@/engine/pilotList/fleetPaste';
import { formatDistanceKm } from '@/engine/pilotList/formatDistanceKm';
import { spaceOfSystem } from '@/engine/pilotList/grouping';
import { newArrivals, previousNamesFor } from '@/engine/pilotList/localDiff';
import { leftNames } from '@/engine/pilotList/localReport';
import { compareScans, previousFor } from '@/engine/pilotList/scanCompare';
import { nearLabel } from '@/engine/pilotList/scanSystem';
import { useCharacterShipTypeId } from '@/features/character/ship';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { useManualShip } from '../ownShip';
import { useHereSpace } from '../useHereSpace';
import { reportPilots, useLocalRead } from '../useLocalRead';
import { commsLine } from './comms';
import type { HalfKind, LocalHalf, ScanHalf, SystemFix } from './reportStore';
import { shareSource } from './shareSource';
import { useShipData } from './shipData';
import { localSince, scanSince } from './since';
import { buildFacts } from './summary';
import { nearPlace, pasteAge, REPORT, voiceOf, type Audience } from './text';

const AGE_TICK_MS = 5_000;

export interface ShownReport {
  local: LocalHalf | null;
  scan: ScanHalf | null;
  latest: HalfKind | null;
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

function useCharacterName(characterId: number | null): string | null {
  return (
    useLiveQuery(
      async () =>
        characterId === null ? null : ((await db.characters.get(characterId))?.name ?? null),
      [characterId]
    ) ?? null
  );
}

export function useReportModel(
  report: ShownReport,
  audience: Audience,
  fleet: readonly FleetMember[]
) {
  const { t } = useTranslation();
  const voice = voiceOf(audience);
  const own = audience === 'own';
  const { local, scan, latest } = report;
  const shipLoad = useShipData();
  const ships = shipLoad.data;
  const system = reportSystem(report);

  const entry = useSystemEntry(system?.systemId ?? null);
  const here = useHereSpace();
  const space = entry ? spaceOfSystem(entry) : own ? here.space : null;
  const ratedSpace = own && here.current.source === 'picked' ? here.space : space;
  const showHere =
    entry == null || here.current.source === 'picked' || here.current.systemId === system?.systemId;

  const manual = useManualShip();
  const character = useCharacterShipTypeId();
  const self = useCharacterName(useActiveCharacter((state) => state.activeCharacterId));
  const ownTypeId = audience === 'shared' ? null : (manual.typeId ?? character.typeId);
  const ownGroupId = ownTypeId === null ? null : (ships?.infoOf(ownTypeId)?.groupId ?? null);

  const names = useMemo(
    () => (local === null ? null : withoutFleetNames(local.paste.names, fleet)),
    [local, fleet]
  );
  const read = useLocalRead(names, ratedSpace, { viewerStandings: own, revision: local?.id });
  const pilots = local === null ? null : reportPilots(read);
  const previousLocal = local?.previous ?? null;
  const localSystemId = local?.system?.systemId ?? null;
  const previousNames = useMemo(
    () => previousNamesFor(previousLocal, localSystemId),
    [previousLocal, localSystemId]
  );
  const arrivals = useMemo(
    () =>
      names === null || previousNames === null
        ? null
        : newArrivals(names, withoutFleetNames(previousNames, fleet)),
    [names, previousNames, fleet]
  );

  const systemName = entry?.name ?? null;
  const split = useMemo(() => {
    if (scan === null) return null;
    const all = scan.paste.rows;
    const { kept, removed } = splitFleetShips(all, fleet, { system: systemName, self });
    return {
      kept,
      rows: kept.map((index) => all[index]),
      removed: removed.map((index) => all[index]),
    };
  }, [scan, fleet, systemName, self]);
  const rows = split?.rows ?? null;
  const storedScan = scan?.previous;
  const scanSystemId = scan?.system?.systemId ?? null;
  const previousScan = useMemo(
    () => storedScan && previousFor(storedScan, scanSystemId),
    [storedScan, scanSystemId]
  );
  const previousRows = useMemo(
    () => previousScan && withoutRows(previousScan.rows, split?.removed ?? []),
    [previousScan, split]
  );
  const changes = useMemo(() => {
    if (rows === null) return null;
    if (storedScan === undefined || ships === undefined) return undefined;
    if (!previousRows) return null;
    return compareScans(previousRows, rows, {
      counted: (row) => isShipRow(row, ships.infoOf) || isHazardRow(row, ships.infoOf),
      closes: (row) => isShipRow(row, ships.infoOf),
    });
  }, [rows, storedScan, previousRows, ships]);

  const rowNames = new Map(
    [...(previousRows ?? []), ...(rows ?? [])].map((row) => [row.typeId, row.typeName])
  );
  const nameOf = (typeId: number) =>
    ships?.infoOf(typeId) !== undefined
      ? ships.nameOf(typeId)
      : (rowNames.get(typeId) ?? `#${typeId}`);
  const groupLabel = (groupId: number) =>
    t(`travel.pilot.dscan.group.${groupId}`, { defaultValue: '' });
  const near = system?.from === 'scan' ? system.near : null;

  const now = useTicker(AGE_TICK_MS);
  const newestAt = Math.max(local?.at ?? 0, scan?.at ?? 0);
  const scanAgeMs = scan === null ? 0 : Math.max(0, now - scan.at);

  const ages = [
    scan === null || scan.at === 0
      ? null
      : {
          at: scan.at,
          text: [
            t(`${REPORT}age.scanned`, { age: pasteAge(scanAgeMs, t) }),
            near === null || systemName === null
              ? ''
              : t(`${REPORT}age.fromNear`, {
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
          text: t(`${REPORT}age.local`, { age: pasteAge(Math.max(0, now - local.at), t) }),
        },
  ]
    .flatMap((part) => (part === null ? [] : [part]))
    .sort((a, b) => b.at - a.at)
    .map((part) => part.text);
  if (system !== null && system.from !== 'scan' && systemName !== null) {
    ages.push(t(`${REPORT}age.location`, { context: system.from === 'sender' ? 'shared' : voice }));
  }

  const loadingPilots =
    local !== null && names !== null && names.length > 0 && read.rows.length === 0;
  const localReady =
    pilots !== null && !loadingPilots && !read.failed && !pilots.some((pilot) => pilot.pending);
  const facts = buildFacts({
    t,
    voice,
    absent: own ? undefined : 'absent',
    ships,
    nameOf,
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
  if (latest === 'scan' && changes) {
    since = scanSince(changes, nameOf, t, voice);
  } else if (latest === 'local' && arrivals !== null && localReady && previousNames !== null) {
    const left = leftNames(names ?? [], withoutFleetNames(previousNames, fleet));
    since = localSince(pilots, arrivals, left, t);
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
      update: latest === 'local',
    });

  return {
    voice,
    own,
    shipLoad,
    ships,
    nameOf,
    groupLabel,
    now,
    read,
    pilots,
    arrivals,
    rows,
    changes,
    facts,
    since,
    showHere,
    header: {
      system: systemName,
      security: entry?.security ?? null,
      age: ages.join(' · '),
      stale: audience !== 'shared' && scan !== null && scan.at !== 0 && scanAgeMs >= SCAN_STALE_MS,
      ownShip:
        audience === 'shared'
          ? null
          : {
              manualTypeId: manual.typeId,
              autoTypeId: character.typeId,
              setTypeId: manual.setTypeId,
            },
    },
    comms: newestAt === 0 ? null : line(null),
    located: near === null || systemName === null ? null : line(nearLabel(near.name)),
    threats:
      rows === null || ships === undefined ? [] : threatHulls(rows, ships.infoOf, ownGroupId),
    shipName: ownTypeId === null || ownGroupId === null ? null : nameOf(ownTypeId),
    wormholeSpace: space === 'wormhole',
    source: shareSource({ local, scan }, fleet, {
      keptRows: split?.kept ?? null,
      systemId: system?.systemId ?? null,
    }),
  };
}
