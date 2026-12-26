import { hullRankOf, killThresholdRank, ownShipRank } from './dscanDanger';
import { isCapitalOrBlackOps, roleOfType, type DscanTypeInfo } from './dscanRoles';
import { isOnGridKm } from './formatDistanceKm';
import type { DscanRow } from './parsePilotPaste';

export type Concern = 'pin' | 'more' | 'hurt';
export type InfoOf = (typeId: number) => DscanTypeInfo | undefined;

const TACKLE_GROUPS: ReadonlySet<number> = new Set([541, 894, 831]);
const MOBILE_WARP_DISRUPTOR_GROUP = 361;
const CYNO_BEACON_GROUP = 4093;
const COMBAT_PROBE_TYPES: ReadonlySet<number> = new Set([30028, 30486, 85747]);
const CYNO_FIELD_TYPES: ReadonlySet<number> = new Set([21094, 28650, 52696, 57425, 59631]);
const SHIP_ROLES: ReadonlySet<string> = new Set([
  'capitals',
  'industrial',
  'transport',
  'support',
  'dps',
]);
const CONCERN_RANK: Record<Concern, number> = { pin: 0, more: 1, hurt: 2 };
const NO_CONCERN_RANK = 3;

export function isShipType(typeId: number, infoOf: InfoOf): boolean {
  const role = roleOfType(infoOf(typeId), '');
  return role !== null && SHIP_ROLES.has(role);
}

export const isShipRow = (row: DscanRow, infoOf: InfoOf) => isShipType(row.typeId, infoOf);

const isCombatProbe = (row: DscanRow) => COMBAT_PROBE_TYPES.has(row.typeId);

const isCynoBeacon = (row: DscanRow, infoOf: InfoOf) =>
  CYNO_FIELD_TYPES.has(row.typeId) || infoOf(row.typeId)?.groupId === CYNO_BEACON_GROUP;

export const isHazardRow = (row: DscanRow, infoOf: InfoOf) =>
  isCombatProbe(row) ||
  isCynoBeacon(row, infoOf) ||
  infoOf(row.typeId)?.groupId === MOBILE_WARP_DISRUPTOR_GROUP;

export function concernOf(
  row: DscanRow,
  infoOf: InfoOf,
  ownShipGroupId: number | null
): Concern | null {
  const info = infoOf(row.typeId);
  if (info === undefined || !isShipRow(row, infoOf)) return null;
  if (TACKLE_GROUPS.has(info.groupId)) return 'pin';
  if (isCapitalOrBlackOps(info.groupId)) return 'more';
  const rank = hullRankOf(info.groupId);
  const threshold = killThresholdRank(ownShipRank(ownShipGroupId));
  return roleOfType(info, row.typeName) === 'dps' && (rank === null || rank >= threshold)
    ? 'hurt'
    : null;
}

export interface HullPlace {
  typeId: number;
  count: number;
  minKm: number | null;
  maxKm: number | null;
}

export interface ThreatHull extends HullPlace {
  groupId: number;
  concern: Concern;
  onGrid: number;
  unreadable: boolean;
}

export type Where = 'on' | 'off' | 'unread';

const whereOf = (row: DscanRow): Where =>
  isOnGridKm(row.distanceKm) ? 'on' : row.unreadable === true ? 'unread' : 'off';

const WHERE_ORDER: readonly Where[] = ['on', 'off', 'unread'];

function placeOf(typeId: number, rows: readonly DscanRow[]): HullPlace {
  const km = rows.flatMap((row) => (row.distanceKm === null ? [] : [row.distanceKm]));
  return {
    typeId,
    count: rows.length,
    minKm: km.length === 0 ? null : Math.min(...km),
    maxKm: km.length === 0 ? null : Math.max(...km),
  };
}

function byType(rows: readonly DscanRow[]): Map<number, DscanRow[]> {
  const out = new Map<number, DscanRow[]>();
  for (const row of rows) {
    const list = out.get(row.typeId);
    if (list === undefined) out.set(row.typeId, [row]);
    else list.push(row);
  }
  return out;
}

const nearer = (a: number | null, b: number | null) =>
  (a ?? Number.POSITIVE_INFINITY) - (b ?? Number.POSITIVE_INFINITY) || 0;

export function threatHulls(
  rows: readonly DscanRow[],
  infoOf: InfoOf,
  ownShipGroupId: number | null
): ThreatHull[] {
  const out = WHERE_ORDER.flatMap((where) =>
    [...byType(rows.filter((row) => whereOf(row) === where))].flatMap(
      ([typeId, list]): ThreatHull[] => {
        const concern = concernOf(list[0], infoOf, ownShipGroupId);
        const groupId = infoOf(typeId)?.groupId;
        if (concern === null || groupId === undefined) return [];
        const onGrid = where === 'on' ? list.length : 0;
        return [
          { ...placeOf(typeId, list), groupId, concern, onGrid, unreadable: where === 'unread' },
        ];
      }
    )
  );
  return out.sort(
    (a, b) =>
      Number(a.onGrid === 0) - Number(b.onGrid === 0) ||
      CONCERN_RANK[a.concern] - CONCERN_RANK[b.concern] ||
      nearer(a.minKm, b.minKm)
  );
}

export function shipPlaces(
  rows: readonly DscanRow[],
  infoOf: InfoOf,
  ownShipGroupId: number | null
): { grid: HullPlace[]; scan: HullPlace[] } {
  const rankOf = (typeId: number) => {
    const row = rows.find((candidate) => candidate.typeId === typeId);
    const concern = row === undefined ? null : concernOf(row, infoOf, ownShipGroupId);
    return concern === null ? NO_CONCERN_RANK : CONCERN_RANK[concern];
  };
  const place = (list: DscanRow[]) =>
    [...byType(list)]
      .map(([typeId, hullRows]) => placeOf(typeId, hullRows))
      .sort((a, b) => rankOf(a.typeId) - rankOf(b.typeId) || nearer(a.minKm, b.minKm));
  const ships = rows.filter((row) => isShipRow(row, infoOf));
  return {
    grid: place(ships.filter((row) => isOnGridKm(row.distanceKm))),
    scan: place(ships.filter((row) => !isOnGridKm(row.distanceKm))),
  };
}

export interface FactItem {
  typeId: number;
  count: number;
  km: number | null;
}

function factItems(rows: readonly DscanRow[]): FactItem[] {
  const grid = rows.filter((row) => row.distanceKm !== null);
  const scan = rows.filter((row) => row.distanceKm === null);
  return [grid, scan]
    .flatMap((list) =>
      [...byType(list)].map(([typeId, hullRows]) => ({
        typeId,
        count: hullRows.length,
        km: placeOf(typeId, hullRows).minKm,
      }))
    )
    .sort((a, b) => nearer(a.km, b.km));
}

export interface PinFact {
  nearest: { typeId: number; km: number } | null;
  count: number;
  others: FactItem[];
}

export function pinFact(rows: readonly DscanRow[], infoOf: InfoOf): PinFact {
  const tackle = rows.filter((row) => {
    const groupId = infoOf(row.typeId)?.groupId;
    return (
      groupId !== undefined &&
      (TACKLE_GROUPS.has(groupId) || groupId === MOBILE_WARP_DISRUPTOR_GROUP)
    );
  });
  const [first] = tackle
    .filter((row) => row.distanceKm !== null)
    .sort((a, b) => nearer(a.distanceKm, b.distanceKm));
  const rest = tackle.filter((row) => row !== first);
  return {
    nearest:
      first === undefined || first.distanceKm === null
        ? null
        : { typeId: first.typeId, km: first.distanceKm },
    count: tackle.length,
    others: factItems(rest),
  };
}

export function moreFact(
  rows: readonly DscanRow[],
  infoOf: InfoOf
): { count: number; items: FactItem[] } {
  const more = rows.filter((row) => {
    const groupId = infoOf(row.typeId)?.groupId;
    if (isCynoBeacon(row, infoOf)) return true;
    return groupId !== undefined && isCapitalOrBlackOps(groupId);
  });
  return { count: more.length, items: factItems(more) };
}

export function combatProbes(rows: readonly DscanRow[]): { count: number; km: number | null } {
  const probes = rows.filter(isCombatProbe);
  const km = probes.flatMap((row) => (row.distanceKm === null ? [] : [row.distanceKm]));
  return { count: probes.length, km: km.length === 0 ? null : Math.min(...km) };
}

export interface TableRow extends HullPlace {
  groupId: number | null;
  where: Where;
}

export function tableRows(rows: readonly DscanRow[], infoOf: InfoOf): TableRow[] {
  const listed = rows.filter((row) => roleOfType(infoOf(row.typeId), row.typeName) !== null);
  return WHERE_ORDER.flatMap((where) =>
    [...byType(listed.filter((row) => whereOf(row) === where))].map(([typeId, list]) => ({
      ...placeOf(typeId, list),
      groupId: infoOf(typeId)?.groupId ?? null,
      where,
    }))
  );
}
