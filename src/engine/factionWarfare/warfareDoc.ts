import { isFiniteNumber, isPlainRecord } from '@/engine/guards';
import type {
  InsurgencySnapshot,
  InsurgencySystemSnapshot,
} from '../../../functions/src/factionWarfareSnapshot';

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

export type { InsurgencySnapshot as Insurgency, InsurgencySystemSnapshot as InsurgencySystem };

export interface WarfareDoc {
  updatedAt: number;
  changes: ReadonlyMap<number, WarfareChange> | null;
  days: readonly WarfareDay[];
  insurgencies: { updatedAt: number; active: readonly InsurgencySnapshot[] } | null;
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

const isSystem = (value: unknown): value is InsurgencySystemSnapshot =>
  isPlainRecord(value) &&
  isFiniteNumber(value.id) &&
  isFiniteNumber(value.corruption) &&
  isFiniteNumber(value.corruptionPercent) &&
  isFiniteNumber(value.suppression) &&
  isFiniteNumber(value.suppressionPercent);

const isInsurgency = (value: unknown): value is InsurgencySnapshot =>
  isPlainRecord(value) &&
  isFiniteNumber(value.pirateFactionId) &&
  isFiniteNumber(value.baseSystemId) &&
  isFiniteNumber(value.corruptionNeeded) &&
  isFiniteNumber(value.suppressionNeeded) &&
  Array.isArray(value.systems) &&
  value.systems.every(isSystem);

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
      Array.isArray(insurgencies.active) &&
      insurgencies.active.every(isInsurgency)
        ? { updatedAt: insurgencies.updatedAt, active: insurgencies.active }
        : null,
  };
}

const FULL = 100;

export const isCorrupted = (s: InsurgencySystemSnapshot) => s.corruptionPercent >= FULL;
export const isSuppressed = (s: InsurgencySystemSnapshot) => s.suppressionPercent >= FULL;

export function insurgencyRace(insurgency: InsurgencySnapshot) {
  return {
    corrupted: insurgency.systems.filter(isCorrupted).length,
    suppressed: insurgency.systems.filter(isSuppressed).length,
  };
}
