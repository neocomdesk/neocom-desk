import { parseWarfareDoc, type WarfareDoc } from '@/engine/factionWarfare/warfareDoc';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';

export const WARFARE_R2_URL = 'https://data.neocomdesk.com/faction-warfare/latest.json';
export const WARFARE_POLL_MS = 5 * MINUTE_MS;
export const WARFARE_OLD_AFTER_MS = HOUR_MS;
const R2_READ_TIMEOUT_MS = 20_000;

let lastGood: WarfareDoc | null = null;

async function readR2(): Promise<WarfareDoc | null> {
  try {
    const res = await fetch(WARFARE_R2_URL, { signal: AbortSignal.timeout(R2_READ_TIMEOUT_MS) });
    return res.ok ? parseWarfareDoc(await res.json()) : null;
  } catch {
    return null;
  }
}

export async function loadWarfareDoc(): Promise<WarfareDoc> {
  lastGood = (await readR2()) ?? lastGood;
  if (lastGood === null) throw new Error('faction warfare snapshot unavailable');
  return lastGood;
}

export function resetWarfareCache(): void {
  lastGood = null;
}
