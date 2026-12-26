import { isShipRow } from '@/engine/pilotList/dscanThreats';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import { scanSystem } from '@/engine/pilotList/scanSystem';
import { loadCurrentSystemId } from '@/features/route/currentSystem';
import { loadSolarSystemsByName } from '@/sde/solarSystems';
import type { SystemFix } from './reportStore';
import { loadShipData } from './shipData';

const LOCATION_STALE_MS = 15_000;

export async function systemFromScan(rows: readonly DscanRow[]): Promise<SystemFix | null> {
  const [byName, ships] = await Promise.all([loadSolarSystemsByName(), loadShipData()]);
  if (!byName) return null;
  const found = scanSystem(
    rows,
    (name) => byName.get(name.toLowerCase())?.id ?? null,
    (typeId) => isShipRow({ typeId, name: '', typeName: '', distanceKm: null }, ships.infoOf)
  );
  return found === null ? null : { ...found, from: 'scan' };
}

export async function systemFromLocation(characterId: number | null): Promise<SystemFix | null> {
  if (characterId === null) return null;
  const systemId = await loadCurrentSystemId(characterId, LOCATION_STALE_MS).catch(() => null);
  return systemId === null ? null : { systemId, from: 'location', near: null };
}
