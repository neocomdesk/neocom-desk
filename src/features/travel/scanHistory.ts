import { db } from '@/db';
import { parseStoredScan, previousFor, type StoredScan } from '@/engine/pilotList/scanCompare';

const LAST_SCAN_KEY = 'dscan.lastScan';
const LAST_LOCAL_KEY = 'local.lastPaste';

export async function swapLastScan(current: StoredScan): Promise<StoredScan | null> {
  const stored = parseStoredScan((await db.settings.get(LAST_SCAN_KEY))?.value);
  await db.settings.put({ key: LAST_SCAN_KEY, value: current });
  return previousFor(stored, current.systemId);
}

export async function swapLastLocal(names: readonly string[]): Promise<string[] | null> {
  const stored = (await db.settings.get(LAST_LOCAL_KEY))?.value;
  const previous = Array.isArray(stored) ? (stored as string[]) : null;
  await db.settings.put({ key: LAST_LOCAL_KEY, value: [...names] });
  return previous;
}
