import { isPilotName, type DscanRow } from './parsePilotPaste';

export interface FleetMember {
  name: string;
  shipTypeId: number | null;
}

export function parseFleetPaste(
  text: string,
  shipTypeIdOf: (name: string) => number | null
): FleetMember[] {
  const members = new Map<string, FleetMember>();
  for (const line of text.split(/\r?\n/)) {
    const [name = '', ...columns] = line.split('\t').map((column) => column.trim());
    if (name === '' || !isPilotName(name) || members.has(name.toLowerCase())) continue;
    let shipTypeId: number | null = null;
    for (const column of columns) {
      shipTypeId = shipTypeIdOf(column);
      if (shipTypeId !== null) break;
    }
    members.set(name.toLowerCase(), { name, shipTypeId });
  }
  return [...members.values()];
}

export function withoutFleetNames(
  names: readonly string[],
  fleet: readonly FleetMember[]
): string[] {
  const own = new Set(fleet.map((member) => member.name.toLowerCase()));
  return names.filter((name) => !own.has(name.toLowerCase()));
}

export function withoutFleetShips(
  rows: readonly DscanRow[],
  fleet: readonly FleetMember[]
): number[] {
  const dropped = new Set<number>();
  const farthestFirst = rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        (b.row.distanceKm ?? Number.MAX_VALUE) - (a.row.distanceKm ?? Number.MAX_VALUE) ||
        b.index - a.index
    );
  for (const { shipTypeId } of fleet) {
    if (shipTypeId === null) continue;
    const match = farthestFirst.find(
      ({ row, index }) => row.typeId === shipTypeId && !dropped.has(index)
    );
    if (match !== undefined) dropped.add(match.index);
  }
  return rows.flatMap((_, index) => (dropped.has(index) ? [] : [index]));
}
