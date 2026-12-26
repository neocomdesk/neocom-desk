import { MINUTE_MS } from '@/lib/age';
import { isPilotName, MAX_LOCAL_NAMES, readDscanText, type DscanRow } from './parsePilotPaste';

export const DSCAN_SNAPSHOT_VERSION = 1;

export const MAX_DSCAN_SNAPSHOT_CHARS = 50_000;

export interface DscanSnapshot {
  v: typeof DSCAN_SNAPSHOT_VERSION;
  text: string;
  names?: string[];
  overflow?: number;
  scanAt?: number;
  localAt?: number;
  systemId?: number;
}

export interface SnapshotSource {
  scanText: string | null;
  names: readonly string[] | null;
  overflow?: number;
  scanAt?: number | null;
  localAt?: number | null;
  systemId?: number | null;
}

export type BuildDscanSnapshotResult =
  { ok: true; value: DscanSnapshot } | { ok: false; reason: 'not-dscan' | 'too-large' };

export interface ReadSnapshot {
  text: string;
  typeIds: number[];
  rows: DscanRow[];
  names: string[];
  overflow: number;
  scanAt: number | null;
  localAt: number | null;
  systemId: number | null;
}

const positive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;

function namesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Map<string, string>();
  for (const name of value) {
    if (typeof name !== 'string' || !isPilotName(name) || seen.has(name.toLowerCase())) continue;
    seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()].slice(0, MAX_LOCAL_NAMES);
}

const MAX_DATE_MS = 8.64e15;
const CLOCK_SKEW_MS = 5 * MINUTE_MS;
const MAX_OVERFLOW = 10_000;

function pastTime(value: unknown, now: number): number | null {
  const time = positive(value);
  return time === null || time > Math.min(MAX_DATE_MS, now + CLOCK_SKEW_MS) ? null : time;
}

export function buildDscanSnapshot(source: SnapshotSource): BuildDscanSnapshotResult {
  const scan = source.scanText === null ? null : readDscanText(source.scanText);
  const names = namesOf(source.names);
  if (scan === null && names.length === 0) return { ok: false, reason: 'not-dscan' };
  const text = scan?.text ?? '';
  if (text.length > MAX_DSCAN_SNAPSHOT_CHARS) return { ok: false, reason: 'too-large' };
  const value: DscanSnapshot = { v: DSCAN_SNAPSHOT_VERSION, text };
  const overflow = positive(source.overflow);
  const scanAt = positive(source.scanAt);
  const localAt = positive(source.localAt);
  const systemId = positive(source.systemId);
  if (names.length > 0) value.names = names;
  if (names.length > 0 && overflow !== null) value.overflow = overflow;
  if (scan !== null && scanAt !== null) value.scanAt = scanAt;
  if (names.length > 0 && localAt !== null) value.localAt = localAt;
  if (systemId !== null) value.systemId = systemId;
  return { ok: true, value };
}

export function parseDscanSnapshot(
  payload: unknown,
  now: number = Date.now()
): ReadSnapshot | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const raw = payload as Record<string, unknown>;
  if (raw.v !== DSCAN_SNAPSHOT_VERSION || typeof raw.text !== 'string') return null;
  if (raw.text.length > MAX_DSCAN_SNAPSHOT_CHARS) return null;
  const scan = readDscanText(raw.text);
  const names = namesOf(raw.names);
  if (scan === null && (raw.text !== '' || names.length === 0)) return null;
  return {
    text: scan?.text ?? '',
    typeIds: scan?.typeIds ?? [],
    rows: scan?.rows ?? [],
    names,
    overflow: names.length > 0 ? Math.min(positive(raw.overflow) ?? 0, MAX_OVERFLOW) : 0,
    scanAt: pastTime(raw.scanAt, now),
    localAt: pastTime(raw.localAt, now),
    systemId: positive(raw.systemId),
  };
}

export function dscanSnapshotReuseKey(snapshot: DscanSnapshot): string {
  return JSON.stringify(snapshot);
}
