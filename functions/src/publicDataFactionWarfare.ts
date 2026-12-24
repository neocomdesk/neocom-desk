import { ESI_BASE, esiGet } from './esiClient.js';
import {
  foldFactionWarfare,
  parseFactionWarfareState,
  parseInsurgencies,
  parseWarSystems,
  type FactionWarfareDoc,
  type FactionWarfareState,
} from './factionWarfareSnapshot.js';
import { fetchInsurgencyFeed } from './publicDataLawlessSystems.js';
import { createR2Get, createR2Put, r2ConfigFromEnv, type R2Get, type R2Put } from './r2Client.js';

export const FACTION_WARFARE_R2_KEY = 'faction-warfare/latest.json';
export const FACTION_WARFARE_STATE_R2_KEY = 'faction-warfare/state.json';
const DOC_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' };
const STATE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export interface PublicFactionWarfareDeps {
  get: R2Get;
  put: R2Put;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export async function putFactionWarfareState(
  put: R2Put,
  state: FactionWarfareState
): Promise<void> {
  await put(FACTION_WARFARE_STATE_R2_KEY, JSON.stringify(state), STATE_HEADERS);
}

export async function publishFactionWarfare(deps: PublicFactionWarfareDeps): Promise<string[]> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = (deps.now ?? Date.now)();
  const [stored, esi, feed] = await Promise.all([
    deps.get(FACTION_WARFARE_STATE_R2_KEY),
    esiGet(`${ESI_BASE}/fw/systems/`, { fetchImpl }),
    fetchInsurgencyFeed(fetchImpl).catch(() => null),
  ]);
  const war = esi.kind === 'ok' ? parseWarSystems(esi.body) : null;
  const insurgencies = parseInsurgencies(feed);
  const failed = [
    ...(war === null ? ['ESI faction warfare systems'] : []),
    ...(insurgencies === null ? ['insurgency feed'] : []),
  ];
  if (failed.length === 2) return failed;
  const state = foldFactionWarfare(parseFactionWarfareState(stored), now, war, insurgencies);
  const doc: FactionWarfareDoc = {
    updatedAt: state.war?.updatedAt ?? now,
    changes: state.war?.changes ?? null,
    days: state.days,
    insurgencies: state.insurgencies,
  };
  await deps.put(FACTION_WARFARE_R2_KEY, JSON.stringify(doc), DOC_HEADERS);
  await putFactionWarfareState(deps.put, state);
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
  const message = `Faction warfare: could not read ${failed.join(', ')}`;
  if (failed.length === 2) throw new Error(message);
  if (failed.length > 0) console.warn(`::warning::${message}`);
}
