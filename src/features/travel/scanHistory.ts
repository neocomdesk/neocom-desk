import { db } from '@/db';
import { parseStoredLocal, type StoredLocal } from '@/engine/pilotList/localDiff';
import { parseStoredScan, type StoredScan } from '@/engine/pilotList/scanCompare';

const LAST_SCAN_KEY = 'dscan.lastScan';
const LAST_LOCAL_KEY = 'local.lastPaste';

export async function swapLastScan(current: StoredScan): Promise<StoredScan | null> {
  const stored = parseStoredScan((await db.settings.get(LAST_SCAN_KEY))?.value);
  await db.settings.put({ key: LAST_SCAN_KEY, value: current });
  return stored;
}

const readLocal = async () => parseStoredLocal((await db.settings.get(LAST_LOCAL_KEY))?.value);

export async function swapLastLocal(current: StoredLocal): Promise<StoredLocal | null> {
  const stored = await readLocal();
  await db.settings.put({ key: LAST_LOCAL_KEY, value: current });
  return stored;
}

export async function retagLastLocal(at: number, systemId: number): Promise<void> {
  const stored = await readLocal();
  if (stored?.at !== at) return;
  await db.settings.put({ key: LAST_LOCAL_KEY, value: { ...stored, systemId } });
}
