import type { DscanRow } from './parsePilotPaste';

const PLANETARY = /^(.+) ([IVXL]+)( - .+)?$/;
const CUSTOMS = /\((.+) [IVXL]+\)$/;
const SEPARATOR = ' - ';

export interface ScanSystem {
  systemId: number;
  near: { name: string; km: number } | null;
}

interface Reading {
  systemId: number;
  near: string | null;
}

export function nearLabel(place: string): string {
  return place.split(SEPARATOR).slice(0, 2).join(SEPARATOR);
}

function readName(name: string, systemIdOf: (name: string) => number | null): Reading | null {
  const planetary = PLANETARY.exec(name);
  if (planetary !== null) {
    const systemId = systemIdOf(planetary[1]);
    if (systemId !== null) return { systemId, near: name.slice(planetary[1].length + 1) };
  }
  const customs = CUSTOMS.exec(name);
  if (customs !== null) {
    const systemId = systemIdOf(customs[1]);
    if (systemId !== null) return { systemId, near: null };
  }
  const parts = name.split(SEPARATOR);
  for (let length = parts.length - 1; length >= 1; length -= 1) {
    const systemId = systemIdOf(parts.slice(0, length).join(SEPARATOR));
    if (systemId !== null) return { systemId, near: null };
  }
  return null;
}

export function scanSystem(
  rows: readonly DscanRow[],
  systemIdOf: (name: string) => number | null,
  isShip: (typeId: number) => boolean
): ScanSystem | null {
  const readings = rows.flatMap((row) => {
    const reading = isShip(row.typeId) ? null : readName(row.name, systemIdOf);
    return reading === null ? [] : [{ ...reading, km: row.distanceKm }];
  });
  if (readings.length === 0) return null;
  const votes = new Map<number, number>();
  for (const { systemId } of readings) votes.set(systemId, (votes.get(systemId) ?? 0) + 1);
  const systemId = [...votes].sort((a, b) => b[1] - a[1])[0][0];
  let near: ScanSystem['near'] = null;
  for (const reading of readings) {
    if (reading.systemId !== systemId || reading.near === null || reading.km === null) continue;
    if (near === null || reading.km < near.km) near = { name: reading.near, km: reading.km };
  }
  return { systemId, near };
}
