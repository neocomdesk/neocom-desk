import { isFiniteNumber, isRecord } from '@/engine/guards';

export const MIN_LOCAL_OVERLAP = 0.5;

const key = (name: string) => name.trim().toLowerCase();

export function newArrivals(
  current: readonly string[],
  previous: readonly string[] | null,
  minOverlap = MIN_LOCAL_OVERLAP
): Set<string> | null {
  if (!previous || previous.length === 0 || current.length === 0) return null;
  const before = new Set(previous.map(key));
  const added = current.filter((name) => !before.has(key(name)));
  const overlap = (current.length - added.length) / current.length;
  return overlap >= minOverlap ? new Set(added) : null;
}

const STORED_LOCAL_VERSION = 2;

export interface StoredLocal {
  v: typeof STORED_LOCAL_VERSION;
  at: number;
  systemId: number | null;
  names: string[];
}

export const storedLocalOf = (
  names: readonly string[],
  at: number,
  systemId: number | null
): StoredLocal => ({ v: STORED_LOCAL_VERSION, at, systemId, names: [...names] });

const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((name) => typeof name === 'string');

export function parseStoredLocal(value: unknown): StoredLocal | null {
  if (isNames(value)) return storedLocalOf(value, 0, null);
  if (!isRecord(value)) return null;
  const { v, at, systemId, names } = value;
  if (v !== STORED_LOCAL_VERSION || !isFiniteNumber(at) || !isNames(names)) return null;
  if (systemId !== null && !isFiniteNumber(systemId)) return null;
  return storedLocalOf(names, at, systemId);
}

export function previousNamesFor(
  stored: StoredLocal | null,
  systemId: number | null
): string[] | null {
  if (stored === null) return null;
  const comparable = stored.systemId === null || systemId === null || stored.systemId === systemId;
  return comparable ? stored.names : null;
}
