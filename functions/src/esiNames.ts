import { ESI_BASE, esiGet } from './esiClient.js';
import { throwForEsi } from './esiThrow.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';

export type NameLookup = (characterIds: readonly number[]) => Promise<Map<number, string>>;

export function esiCharacterNames(fetchImpl: typeof fetch = fetch): NameLookup {
  return async (characterIds) => {
    const { body } = throwForEsi(
      await esiGet(`${ESI_BASE}/universe/names/`, { body: [...new Set(characterIds)], fetchImpl })
    );
    const rows = Array.isArray(body) ? (body as Record<string, unknown>[]) : [];
    return new Map(
      rows.flatMap((row) =>
        row.category === 'character' && typeof row.id === 'number' && typeof row.name === 'string'
          ? [[row.id, row.name] as const]
          : []
      )
    );
  };
}

export async function esiNames(
  ids: readonly number[],
  fetchImpl: typeof fetch = fetch,
  timeoutMs?: number
): Promise<Map<number, string>> {
  const names = new Map<number, string>();
  const unique = [...new Set(ids)].filter((id) => id > 0);
  if (unique.length === 0) return names;
  const got = await esiGet(`${ESI_BASE}/universe/names/`, { body: unique, fetchImpl, timeoutMs });
  if (got.kind !== 'ok' || !Array.isArray(got.body)) return names;
  for (const row of got.body) {
    if (isPlainRecord(row) && isFiniteNumber(row.id) && typeof row.name === 'string') {
      names.set(row.id, row.name);
    }
  }
  return names;
}
