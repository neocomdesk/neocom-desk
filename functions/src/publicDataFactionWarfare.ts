import { ESI_BASE, ESI_USER_AGENT, esiGet } from './esiClient.js';
import {
  changesSince,
  foldFactionWarfare,
  parseFactionWarfareState,
  parseInsurgencies,
  parseWarSystems,
  type FactionWarfareDoc,
} from './factionWarfareSnapshot.js';
import { INSURGENCY_URL } from './lawlessSystems.js';
import { createR2Get, createR2Put, r2ConfigFromEnv, type R2Get, type R2Put } from './r2Client.js';

export const FACTION_WARFARE_R2_KEY = 'faction-warfare/latest.json';
export const FACTION_WARFARE_STATE_R2_KEY = 'faction-warfare/state.json';
const DOC_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' };
const STATE_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

export interface PublicFactionWarfareDeps {
  get: R2Get;
  put: R2Put;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

async function fetchInsurgencies(fetchImpl: typeof fetch) {
  try {
    const response = await fetchImpl(INSURGENCY_URL, {
      headers: {
        'User-Agent': ESI_USER_AGENT,
        'X-User-Agent': ESI_USER_AGENT,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(30_000),
    });
    return response.ok ? parseInsurgencies(await response.json()) : null;
  } catch {
    return null;
  }
}

export async function publishFactionWarfare(deps: PublicFactionWarfareDeps): Promise<string[]> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = (deps.now ?? Date.now)();
  const [stored, esi, insurgencies] = await Promise.all([
    deps.get(FACTION_WARFARE_STATE_R2_KEY),
    esiGet(`${ESI_BASE}/fw/systems/`, { fetchImpl }),
    fetchInsurgencies(fetchImpl),
  ]);
  const war = esi.kind === 'ok' ? parseWarSystems(esi.body) : null;
  const failed = [
    ...(war === null ? ['ESI faction warfare systems'] : []),
    ...(insurgencies === null ? ['insurgency feed'] : []),
  ];
  if (failed.length === 2) return failed;
  const state = foldFactionWarfare(parseFactionWarfareState(stored), now, war, insurgencies);
  const doc: FactionWarfareDoc = {
    updatedAt: now,
    changes: war === null ? null : changesSince(state.hours, now, war),
    days: state.days,
    insurgencies: state.insurgencies,
  };
  await deps.put(FACTION_WARFARE_R2_KEY, JSON.stringify(doc), DOC_HEADERS);
  await deps.put(FACTION_WARFARE_STATE_R2_KEY, JSON.stringify(state), STATE_HEADERS);
  return failed;
}

export async function runPublicFactionWarfare(
  env: Record<string, string | undefined>
): Promise<void> {
  const config = r2ConfigFromEnv(env);
  const failed = await publishFactionWarfare({
    get: createR2Get(config),
    put: createR2Put(config),
  });
  if (failed.length > 0) throw new Error(`Faction warfare: could not read ${failed.join(', ')}`);
}
