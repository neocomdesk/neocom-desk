import { characterIdsWithScopes } from '@/app/characterIdsWithScopes';
import { ESI_REGISTRY } from '@/esi/registry';
import {
  carryUnread,
  type PriceZoneEnteredFire,
  type PriceZoneEntry,
  type PriceZoneSnapshot,
} from '@/engine/market/priceZones';
import { loadPriceZoneItems } from '@/features/market/priceZonesData';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { SNAPSHOT_SOURCES } from '../eventEntries';
import { is, shapeGuard } from '../snapshotShape';
import { defineDomain } from './defineDomain';
import { currentHub } from './priceAlerts';

const ASSETS_SCOPE = ESI_REGISTRY.getCharacterAssets.scope;

const isPriceZoneEntry = shapeGuard<PriceZoneEntry>({
  typeId: is.number,
  name: is.string,
  regionId: is.number,
  state: is.nullable(is.oneOf(['low', 'high', 'usual'] as const)),
  pinned: is.boolean,
  owned: is.boolean,
  price: is.nullable(is.number),
  pct: is.nullable(is.number),
});

async function loadEntries(characterId: number): Promise<PriceZoneEntry[] | null> {
  const hub = await currentHub(characterId);
  const { items, assetsRead } = await loadPriceZoneItems(characterId, hub);
  if (!assetsRead && (await characterIdsWithScopes([ASSETS_SCOPE])).includes(characterId))
    return null;
  return items.map(({ typeId, name, pinned, held, reading }) => ({
    typeId,
    name,
    regionId: hub.regionId,
    state: reading?.state ?? null,
    pinned,
    owned: held > 0,
    price: reading?.price ?? null,
    pct: reading?.pct ?? null,
  }));
}

export const priceZoneDomain = defineDomain<
  PriceZoneEntry,
  PriceZoneSnapshot,
  PriceZoneEnteredFire
>({
  source: SNAPSHOT_SOURCES.priceZones,
  stateKey: 'notifications.pollerState.priceZones',
  entriesKey: 'entries',
  isEntry: isPriceZoneEntry,
  slow: true,
  forgetWhenOff: true,
  load: async (characterId) => {
    if (useActiveCharacter.getState().activeCharacterId !== characterId) return null;
    try {
      return await loadEntries(characterId);
    } catch {
      return null;
    }
  },
  toSnapshot: (entries, nowMs, prev) => ({
    entries: carryUnread(prev?.entries ?? [], entries),
    nowMs,
  }),
});
