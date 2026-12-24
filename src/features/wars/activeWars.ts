import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { readPublicJson } from '@/lib/publicJson';
import { parseStoredWars, type StoredWar, type StoredWars } from '@/engine/wars';

export const ACTIVE_WARS_R2_URL = 'https://data.neocomdesk.com/active-wars/wars.json';
const ACTIVE_WARS_REREAD_MS = 55 * MINUTE_MS;
export const ACTIVE_WARS_POLL_MS = 15 * MINUTE_MS;
export const ACTIVE_WARS_STALE_AFTER_MS = DAY_MS;

const NONE: readonly StoredWar[] = [];

let lastRead: { at: number; data: unknown } | null = null;
let reading: Promise<void> | null = null;

async function readR2(): Promise<unknown> {
  const body = await readPublicJson(ACTIVE_WARS_R2_URL);
  return freshList(body, Date.now()) === null ? null : body;
}

async function readList(): Promise<void> {
  const fromR2 = await readR2();
  if (fromR2 !== null) lastRead = { at: Date.now(), data: fromR2 };
}

function freshList(data: unknown, now: number): StoredWars | null {
  const stored = parseStoredWars(data);
  return stored === null || now - stored.updatedAt > ACTIVE_WARS_STALE_AFTER_MS ? null : stored;
}

export function freshActiveWars(data: unknown, now: number): readonly StoredWar[] {
  return freshList(data, now)?.wars ?? NONE;
}

export async function loadActiveWarsList(): Promise<StoredWars | null> {
  if (lastRead === null || Date.now() - lastRead.at >= ACTIVE_WARS_REREAD_MS) {
    reading ??= readList().finally(() => {
      reading = null;
    });
    await reading;
  }
  return freshList(lastRead?.data, Date.now());
}

export async function loadActiveWars(): Promise<readonly StoredWar[]> {
  return (await loadActiveWarsList())?.wars ?? NONE;
}

export function resetActiveWarsCache(): void {
  lastRead = null;
  reading = null;
}
