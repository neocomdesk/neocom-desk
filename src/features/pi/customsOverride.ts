export const SYNCED_PI_CUSTOMS_KEY = 'sync.piCustomsRates';

export const SYNCED_PI_COLONY_CUSTOMS_KEY = 'sync.piColonyCustomsRates';

export type CustomsOverrides = Record<number, number>;

export type ColonyCustoms = Record<number, CustomsOverrides>;

const MAX_RATE = 1;

function usableRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_RATE;
}

export function parseCustomsOverrides(raw: unknown): CustomsOverrides {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: CustomsOverrides = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const systemId = Number(key);
    if (!Number.isInteger(systemId) || systemId <= 0) continue;
    if (!usableRate(value)) continue;
    out[systemId] = value;
  }
  return out;
}

export function customsRateFor(
  systemId: number,
  overrides: CustomsOverrides,
  derived: number
): number {
  const own = overrides[systemId];
  return own === undefined ? derived : own;
}

export function withCustomsOverride(
  overrides: CustomsOverrides,
  systemId: number,
  rate: number
): CustomsOverrides {
  if (!Number.isFinite(rate)) return overrides;
  return { ...overrides, [systemId]: Math.min(MAX_RATE, Math.max(0, rate)) };
}

export function withoutCustomsOverride(
  overrides: CustomsOverrides,
  systemId: number
): CustomsOverrides {
  if (overrides[systemId] === undefined) return overrides;
  const next = { ...overrides };
  delete next[systemId];
  return next;
}

export function parseColonyCustoms(raw: unknown): ColonyCustoms {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: ColonyCustoms = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const characterId = Number(key);
    if (!Number.isInteger(characterId) || characterId <= 0) continue;
    const rates = parseCustomsOverrides(value);
    if (Object.keys(rates).length > 0) out[characterId] = rates;
  }
  return out;
}

export function withColonyCustoms(
  all: ColonyCustoms,
  characterId: number,
  planetId: number,
  rate: number | null
): ColonyCustoms {
  const own = all[characterId] ?? {};
  const nextOwn =
    rate === null
      ? withoutCustomsOverride(own, planetId)
      : withCustomsOverride(own, planetId, rate);
  const next = { ...all, [characterId]: nextOwn };
  if (Object.keys(nextOwn).length === 0) delete next[characterId];
  return next;
}

export function withLiveCustoms<
  S extends {
    customsOverrides: CustomsOverrides;
    colonyCustoms?: ColonyCustoms;
    colonyRates?: CustomsOverrides;
  },
>(snapshot: S, characterId: number, systemRaw: unknown, colonyRaw: unknown): S {
  const customsOverrides = parseCustomsOverrides(systemRaw);
  const colonyCustoms = parseColonyCustoms(colonyRaw);
  const unchanged =
    JSON.stringify([customsOverrides, colonyCustoms]) ===
    JSON.stringify([snapshot.customsOverrides ?? {}, snapshot.colonyCustoms ?? {}]);
  if (unchanged) return snapshot;
  return {
    ...snapshot,
    customsOverrides,
    colonyCustoms,
    colonyRates: colonyCustoms[characterId],
  };
}
