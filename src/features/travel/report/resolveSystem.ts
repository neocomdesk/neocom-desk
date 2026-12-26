import { isShipType } from '@/engine/pilotList/dscanThreats';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import { scanSystem } from '@/engine/pilotList/scanSystem';
import { loadCharacterSolarSystemId } from '@/features/character/location';
import { loadSolarSystemsByName } from '@/sde/solarSystems';
import type { SystemFix } from './reportStore';
import { loadShipData } from './shipData';

const LOCATION_STALE_MS = 5_000;

export async function systemFromScan(rows: readonly DscanRow[]): Promise<SystemFix | null> {
  const [byName, ships] = await Promise.all([loadSolarSystemsByName(), loadShipData()]);
  if (!byName) return null;
  const found = scanSystem(
    rows,
    (name) => byName.get(name.toLowerCase())?.id ?? null,
    (typeId) => isShipType(typeId, ships.infoOf)
  );
  return found === null ? null : { ...found, from: 'scan' };
}

export async function systemFromLocation(
  characterId: number | null,
  staleAfterMs: number = LOCATION_STALE_MS
): Promise<SystemFix | null> {
  if (characterId === null) return null;
  const systemId = await loadCharacterSolarSystemId(characterId, staleAfterMs).catch(() => null);
  return systemId === null ? null : { systemId, from: 'location', near: null };
}
