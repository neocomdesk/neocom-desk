import { R2_SNAPSHOT_ORIGIN } from '@/features/contractSearch/r2OfferSnapshot';
import { DAY_MS } from '@/lib/age';
import { readPublicJson } from '@/lib/publicJson';
import {
  PARAGON_INDEX_KEY,
  paragonShipKey,
  parseParagonIndex,
  parseParagonShip,
  type ParagonDesign,
  type ParagonIndex,
} from '../../../functions/src/paragonHubFiles';

export type { ParagonDesign, ParagonIndex };

const PARAGON_STALE_AFTER_MS = DAY_MS;

export const PARAGON_INDEX_URL = `${R2_SNAPSHOT_ORIGIN}/${PARAGON_INDEX_KEY}`;
export const paragonShipUrl = (typeId: number): string =>
  `${R2_SNAPSHOT_ORIGIN}/${paragonShipKey(typeId)}`;

export async function loadParagonIndex(now: number = Date.now()): Promise<ParagonIndex | null> {
  const index = parseParagonIndex(await readPublicJson(PARAGON_INDEX_URL));
  return index === null || now - index.updatedAt > PARAGON_STALE_AFTER_MS ? null : index;
}

export async function loadParagonShip(
  typeId: number,
  now: number = Date.now()
): Promise<ParagonDesign[] | null> {
  const index = await loadParagonIndex(now);
  if (index === null) return null;
  if (!index.ships.has(typeId)) return [];
  return parseParagonShip(await readPublicJson(paragonShipUrl(typeId)), typeId, now);
}
