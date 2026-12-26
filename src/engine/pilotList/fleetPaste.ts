import { isPilotName, type DscanRow } from './parsePilotPaste';

export interface FleetMember {
  name: string;
  system: string | null;
  shipTypeId: number | null;
}

const DSCAN_LINE = /^\d+\t/;
const TREE_HEAD = /^\s*[-+].*\((\d+)\)\s*$/;
const DOCKED = /\(.*\)\s*$/;

export function parseFleetPaste(
  text: string,
  shipTypeIdOf: (name: string) => number | null
): FleetMember[] {
  const members = new Map<string, FleetMember>();
  for (const line of text.replaceAll('*', '').split(/\r?\n/)) {
    if (DSCAN_LINE.test(line)) continue;
    const [name = '', ...columns] = line.split('\t').map((column) => column.trim());
    if (name === '' || !isPilotName(name) || members.has(name.toLowerCase())) continue;
    let shipTypeId: number | null = null;
    let system: string | null = null;
    for (const [index, column] of columns.entries()) {
      shipTypeId = shipTypeIdOf(column);
      if (shipTypeId === null) continue;
      if (index > 0) system = DOCKED.test(columns[0]) ? null : columns[0] || null;
      break;
    }
    members.set(name.toLowerCase(), { name, system, shipTypeId });
  }
  return [...members.values()];
}

export function missingFromTree(text: string, members: readonly FleetMember[]): number {
  const head = text.split(/\r?\n/).find((line) => line.trim() !== '');
  const total = Number(TREE_HEAD.exec(head ?? '')?.[1] ?? 0);
  return Math.max(0, total - members.length);
}

export function withoutFleetNames(
  names: readonly string[],
  fleet: readonly FleetMember[]
): string[] {
  const own = new Set(fleet.map((member) => member.name.toLowerCase()));
  return names.filter((name) => !own.has(name.toLowerCase()));
}

export interface FleetContext {
  system: string | null;
  self: string | null;
}

export function splitFleetShips(
  rows: readonly DscanRow[],
  fleet: readonly FleetMember[],
  { system, self }: FleetContext
): { kept: number[]; removed: number[] } {
  const same = (a: string, b: string | null) => a.toLowerCase() === b?.toLowerCase();
  const dropped = new Set<number>();
  const farthestFirst = rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        (b.row.distanceKm ?? Number.MAX_VALUE) - (a.row.distanceKm ?? Number.MAX_VALUE) ||
        b.index - a.index
    );
  for (const member of fleet) {
    if (member.shipTypeId === null || member.system === null) continue;
    if (!same(member.system, system) || same(member.name, self)) continue;
    const free = farthestFirst.filter(
      ({ row, index }) => row.typeId === member.shipTypeId && !dropped.has(index)
    );
    const named = member.name.toLowerCase();
    const match = free.find(({ row }) => row.name.toLowerCase().includes(named)) ?? free[0];
    if (match !== undefined) dropped.add(match.index);
  }
  const indexes = rows.map((_, index) => index);
  return {
    kept: indexes.filter((index) => !dropped.has(index)),
    removed: indexes.filter((index) => dropped.has(index)),
  };
}

export function withoutRows<T extends Pick<DscanRow, 'typeId' | 'name'>>(
  rows: readonly T[],
  removed: readonly Pick<DscanRow, 'typeId' | 'name'>[]
): T[] {
  const key = (row: Pick<DscanRow, 'typeId' | 'name'>) => `${row.typeId}\t${row.name}`;
  const owed = new Map<string, number>();
  for (const row of removed) owed.set(key(row), (owed.get(key(row)) ?? 0) + 1);
  return rows.filter((row) => {
    const left = owed.get(key(row)) ?? 0;
    owed.set(key(row), left - 1);
    return left <= 0;
  });
}
