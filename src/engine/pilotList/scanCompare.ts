import { isFiniteNumber } from '@/engine/guards';
import type { DscanRow } from './parsePilotPaste';

export const CLOSING_FALL = 0.2;
const STORED_SCAN_VERSION = 2;

export interface ScanRecordRow {
  typeId: number;
  name: string;
  distanceKm: number | null;
}

export interface StoredScan {
  v: typeof STORED_SCAN_VERSION;
  at: number;
  systemId: number | null;
  rows: ScanRecordRow[];
}

export function storedScanOf(
  rows: readonly DscanRow[],
  at: number,
  systemId: number | null
): StoredScan {
  return {
    v: STORED_SCAN_VERSION,
    at,
    systemId,
    rows: rows.map(({ typeId, name, distanceKm }) => ({ typeId, name, distanceKm })),
  };
}

function isRecordRow(value: unknown): value is ScanRecordRow {
  if (typeof value !== 'object' || value === null) return false;
  const { typeId, name, distanceKm } = value as Record<string, unknown>;
  return (
    isFiniteNumber(typeId) &&
    typeof name === 'string' &&
    (distanceKm === null || isFiniteNumber(distanceKm))
  );
}

export function parseStoredScan(value: unknown): StoredScan | null {
  if (typeof value !== 'object' || value === null) return null;
  const { v, at, systemId, rows } = value as Record<string, unknown>;
  if (v !== STORED_SCAN_VERSION || !isFiniteNumber(at)) return null;
  if (systemId !== null && !isFiniteNumber(systemId)) return null;
  if (!Array.isArray(rows) || !rows.every(isRecordRow)) return null;
  return { v: STORED_SCAN_VERSION, at, systemId, rows };
}

export function previousFor(stored: StoredScan | null, systemId: number | null): StoredScan | null {
  return stored !== null && stored.systemId === systemId ? stored : null;
}

export interface HullChange {
  typeId: number;
  added: number;
  fewer: number;
  nowOnGrid: number;
  closer: number;
  after: number;
}

export interface Closing {
  typeId: number;
  reason: 'grid' | 'closer';
}

export interface ScanChanges {
  hulls: HullChange[];
  closing: Closing[];
  unchanged: boolean;
}

export type ChangeLabel = 'nowOnGrid' | 'added' | 'fewer' | 'gone';

export function changeLabel(change: HullChange): ChangeLabel | null {
  if (change.nowOnGrid > 0) return 'nowOnGrid';
  if (change.added > 0) return change.after > 0 ? 'added' : null;
  if (change.fewer > 0) return change.after === 0 ? 'gone' : 'fewer';
  return null;
}

const nearestFirst = (a: ScanRecordRow, b: ScanRecordRow) =>
  (a.distanceKm ?? Number.MAX_VALUE) - (b.distanceKm ?? Number.MAX_VALUE);

function uniqueByName(rows: readonly ScanRecordRow[]): Map<string, ScanRecordRow> {
  const seen = new Map<string, ScanRecordRow[]>();
  for (const row of rows) {
    if (row.name === '') continue;
    seen.set(row.name, [...(seen.get(row.name) ?? []), row]);
  }
  return new Map([...seen].flatMap(([name, list]) => (list.length === 1 ? [[name, list[0]]] : [])));
}

function pairRows(
  before: readonly ScanRecordRow[],
  after: readonly ScanRecordRow[]
): [ScanRecordRow, ScanRecordRow][] {
  const named = uniqueByName(before);
  const pairs: [ScanRecordRow, ScanRecordRow][] = [];
  const used = new Set<ScanRecordRow>();
  const restAfter: ScanRecordRow[] = [];
  const afterNamed = uniqueByName(after);
  for (const row of after) {
    const match = afterNamed.get(row.name) === row ? named.get(row.name) : undefined;
    if (match === undefined) restAfter.push(row);
    else {
      pairs.push([match, row]);
      used.add(match);
    }
  }
  const restBefore = before.filter((row) => !used.has(row)).sort(nearestFirst);
  restAfter.sort(nearestFirst).forEach((row, i) => {
    if (i < restBefore.length) pairs.push([restBefore[i], row]);
  });
  return pairs;
}

export function compareScans(
  previous: readonly ScanRecordRow[],
  current: readonly ScanRecordRow[],
  counted: (typeId: number) => boolean = () => true
): ScanChanges {
  const group = (rows: readonly ScanRecordRow[]) => {
    const out = new Map<number, ScanRecordRow[]>();
    for (const row of rows) {
      if (counted(row.typeId)) out.set(row.typeId, [...(out.get(row.typeId) ?? []), row]);
    }
    return out;
  };
  const before = group(previous);
  const after = group(current);
  const hulls: HullChange[] = [];
  const closing: Closing[] = [];
  for (const typeId of new Set([...after.keys(), ...before.keys()])) {
    const then = before.get(typeId) ?? [];
    const now = after.get(typeId) ?? [];
    let nowOnGrid = 0;
    let closer = 0;
    for (const [from, to] of pairRows(then, now)) {
      if (to.distanceKm === null) continue;
      if (from.distanceKm === null) nowOnGrid += 1;
      else if (to.distanceKm <= from.distanceKm * (1 - CLOSING_FALL)) closer += 1;
    }
    for (let i = 0; i < nowOnGrid; i += 1) closing.push({ typeId, reason: 'grid' });
    for (let i = 0; i < closer; i += 1) closing.push({ typeId, reason: 'closer' });
    const added = Math.max(0, now.length - then.length);
    const fewer = Math.max(0, then.length - now.length);
    if (added + fewer + nowOnGrid + closer > 0) {
      hulls.push({ typeId, added, fewer, nowOnGrid, closer, after: now.length });
    }
  }
  return { hulls, closing, unchanged: hulls.length === 0 };
}
