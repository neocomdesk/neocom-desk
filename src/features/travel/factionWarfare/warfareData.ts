import { parseWarfareDoc, type WarfareDoc } from '@/engine/factionWarfare/warfareDoc';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';
import { readPublicJson } from '@/lib/publicJson';

export const WARFARE_R2_URL = 'https://data.neocomdesk.com/faction-warfare/latest.json';
export const WARFARE_POLL_MS = 5 * MINUTE_MS;
export const WARFARE_OLD_AFTER_MS = HOUR_MS;

let lastGood: WarfareDoc | null = null;

export async function loadWarfareDoc(): Promise<WarfareDoc> {
  lastGood = parseWarfareDoc(await readPublicJson(WARFARE_R2_URL)) ?? lastGood;
  if (lastGood === null) throw new Error('faction warfare snapshot unavailable');
  return lastGood;
}

export function resetWarfareCache(): void {
  lastGood = null;
}
