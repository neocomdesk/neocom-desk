import { isFiniteNumber, isPlainRecord } from '@/engine/guards';

export type PirateFaction = 'guristas' | 'angel';

export const PIRATE_FACTION_IDS: Record<PirateFaction, number> = {
  guristas: 500010,
  angel: 500011,
};

export type WarfareChange = number | 'captured';

export interface WarfareDay {
  date: string;
  held: ReadonlyMap<number, number>;
}

export interface InsurgencySystem {
  id: number;
  corruption: number;
  corruptionPercent: number;
  suppression: number;
  suppressionPercent: number;
}

export interface Insurgency {
  pirateFactionId: number;
  baseSystemId: number;
  corruptionNeeded: number;
  suppressionNeeded: number;
  systems: readonly InsurgencySystem[];
}

export interface WarfareDoc {
  updatedAt: number;
  changes: ReadonlyMap<number, WarfareChange> | null;
  days: readonly WarfareDay[];
  insurgencies: { updatedAt: number; active: readonly Insurgency[] } | null;
}

function numbersById(value: unknown): Map<number, number> {
  if (!isPlainRecord(value)) return new Map();
  return new Map(
    Object.entries(value).flatMap(([id, n]) =>
      isFiniteNumber(n) ? [[Number(id), n] as const] : []
    )
  );
}

function parseChanges(value: unknown): WarfareDoc['changes'] {
  if (!isPlainRecord(value)) return null;
  return new Map(
    Object.entries(value).flatMap(([id, change]) =>
      change === 'captured' || isFiniteNumber(change) ? [[Number(id), change] as const] : []
    )
  );
}

function parseSystem(value: unknown): InsurgencySystem[] {
  if (!isPlainRecord(value)) return [];
  const { id, corruption, corruptionPercent, suppression, suppressionPercent } = value;
  return isFiniteNumber(id) &&
    isFiniteNumber(corruption) &&
    isFiniteNumber(corruptionPercent) &&
    isFiniteNumber(suppression) &&
    isFiniteNumber(suppressionPercent)
    ? [{ id, corruption, corruptionPercent, suppression, suppressionPercent }]
    : [];
}

function parseInsurgency(value: unknown): Insurgency[] {
  if (!isPlainRecord(value) || !Array.isArray(value.systems)) return [];
  const { pirateFactionId, baseSystemId, corruptionNeeded, suppressionNeeded, systems } = value;
  return isFiniteNumber(pirateFactionId) &&
    isFiniteNumber(baseSystemId) &&
    isFiniteNumber(corruptionNeeded) &&
    isFiniteNumber(suppressionNeeded)
    ? [
        {
          pirateFactionId,
          baseSystemId,
          corruptionNeeded,
          suppressionNeeded,
          systems: systems.flatMap(parseSystem),
        },
      ]
    : [];
}

export function parseWarfareDoc(body: unknown): WarfareDoc | null {
  if (!isPlainRecord(body) || !isFiniteNumber(body.updatedAt)) return null;
  const { insurgencies } = body;
  return {
    updatedAt: body.updatedAt,
    changes: parseChanges(body.changes),
    days: (Array.isArray(body.days) ? body.days : []).flatMap((day) =>
      isPlainRecord(day) && typeof day.date === 'string'
        ? [{ date: day.date, held: numbersById(day.held) }]
        : []
    ),
    insurgencies:
      isPlainRecord(insurgencies) &&
      isFiniteNumber(insurgencies.updatedAt) &&
      Array.isArray(insurgencies.active)
        ? {
            updatedAt: insurgencies.updatedAt,
            active: insurgencies.active.flatMap(parseInsurgency),
          }
        : null,
  };
}

const FULL = 100;

export const isCorrupted = (s: InsurgencySystem) => s.corruptionPercent >= FULL;
export const isSuppressed = (s: InsurgencySystem) => s.suppressionPercent >= FULL;

export function insurgencyRace(insurgency: Insurgency) {
  return {
    corrupted: insurgency.systems.filter(isCorrupted).length,
    suppressed: insurgency.systems.filter(isSuppressed).length,
  };
}
