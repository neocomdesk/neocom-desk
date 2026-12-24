import { parseFreshLawless } from '@/engine/route/lawless';
import { readPublicJson } from '@/lib/publicJson';

export const LAWLESS_R2_URL = 'https://data.neocomdesk.com/lawless-systems/systems.json';
const REREAD_AFTER_MS = 5 * 60 * 1000;

let lastRead: { at: number; data: unknown } | null = null;
let reading: Promise<void> | null = null;

async function readR2(): Promise<unknown> {
  const body = await readPublicJson(LAWLESS_R2_URL);
  return parseFreshLawless(body, Date.now()) !== null ? body : null;
}

async function readList(): Promise<void> {
  lastRead = { at: Date.now(), data: (await readR2()) ?? lastRead?.data ?? null };
}

export const LAWLESS_POLL_MS = REREAD_AFTER_MS;

export async function loadFreshLawless(): Promise<ReadonlySet<number> | null> {
  if (lastRead === null || Date.now() - lastRead.at >= REREAD_AFTER_MS) {
    reading ??= readList().finally(() => {
      reading = null;
    });
    await reading;
  }
  const ids = parseFreshLawless(lastRead?.data, Date.now());
  return ids === null ? null : new Set(ids);
}

export function resetLawlessSystemsCache(): void {
  lastRead = null;
  reading = null;
}
