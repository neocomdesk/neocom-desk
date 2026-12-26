import { isFiniteNumber, isRecord } from '@/engine/guards';
import type { Where } from './dscanThreats';
import { isOnGridKm } from './formatDistanceKm';
import type { DscanRow } from './parsePilotPaste';

export const CLOSING_FALL = 0.2;
const STORED_SCAN_VERSION = 2;

export type ScanRecordRow = DscanRow;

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
    rows: rows.map((row) => ({ ...row })),
  };
}

function isRecordRow(value: unknown): value is ScanRecordRow {
  if (!isRecord(value)) return false;
  const { typeId, name, typeName, distanceKm, unreadable } = value;
  return (
    isFiniteNumber(typeId) &&
    typeof name === 'string' &&
    typeof typeName === 'string' &&
    (distanceKm === null || isFiniteNumber(distanceKm)) &&
    (unreadable === undefined || unreadable === true)
  );
}

export function parseStoredScan(value: unknown): StoredScan | null {
  if (!isRecord(value)) return null;
  const { v, at, systemId, rows } = value;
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
  newOnGrid: number;
  closer: number;
  noDistance: number;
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

export type ChangeLabel = 'nowOnGrid' | 'added' | 'fewer' | 'gone' | 'noDistance';

export function changeLabels(change: HullChange): ChangeLabel[] {
  const labels: ChangeLabel[] = [];
  if (change.nowOnGrid > 0) labels.push('nowOnGrid');
  if (change.added > change.newOnGrid) labels.push('added');
  if (change.fewer > 0) labels.push(change.after === 0 ? 'gone' : 'fewer');
  if (change.noDistance > 0) labels.push('noDistance');
  return labels;
}

export function rowLabels(change: HullChange, where: Where, hasOnGridRow: boolean): ChangeLabel[] {
  const labels = changeLabels(change);
  if (where === 'on') return labels.filter((label) => label !== 'noDistance');
  return labels.filter(
    (label) => label === 'noDistance' || (!hasOnGridRow && label !== 'nowOnGrid')
  );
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

export interface CompareOptions {
  counted?: (row: ScanRecordRow) => boolean;
  closes?: (row: ScanRecordRow) => boolean;
}

export function compareScans(
  previous: readonly ScanRecordRow[],
  current: readonly ScanRecordRow[],
  { counted = () => true, closes = () => true }: CompareOptions = {}
): ScanChanges {
  const group = (rows: readonly ScanRecordRow[]) => {
    const out = new Map<number, ScanRecordRow[]>();
    for (const row of rows) {
      if (counted(row)) out.set(row.typeId, [...(out.get(row.typeId) ?? []), row]);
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
    const pairs = pairRows(then, now);
    const paired = new Set(pairs.map(([, to]) => to));
    const newOnGrid = now.filter((row) => !paired.has(row) && isOnGridKm(row.distanceKm)).length;
    let nowOnGrid = newOnGrid;
    let closer = 0;
    let noDistance = 0;
    for (const [from, to] of pairs) {
      if (from.unreadable === true || to.unreadable === true) continue;
      if (to.distanceKm === null) {
        if (isOnGridKm(from.distanceKm)) noDistance += 1;
      } else if (!isOnGridKm(from.distanceKm) && isOnGridKm(to.distanceKm)) {
        nowOnGrid += 1;
      } else if (
        from.distanceKm !== null &&
        to.distanceKm < from.distanceKm &&
        to.distanceKm <= from.distanceKm * (1 - CLOSING_FALL)
      ) {
        closer += 1;
      }
    }
    const sample = now[0] ?? then[0];
    if (closes(sample)) {
      for (let i = 0; i < nowOnGrid; i += 1) closing.push({ typeId, reason: 'grid' });
      for (let i = 0; i < closer; i += 1) closing.push({ typeId, reason: 'closer' });
    }
    const added = Math.max(0, now.length - then.length);
    const fewer = Math.max(0, then.length - now.length);
    if (added + fewer + nowOnGrid + closer + noDistance > 0) {
      hulls.push({
        typeId,
        added,
        fewer,
        nowOnGrid,
        newOnGrid,
        closer,
        noDistance,
        after: now.length,
      });
    }
  }
  return { hulls, closing, unchanged: hulls.length === 0 };
}
