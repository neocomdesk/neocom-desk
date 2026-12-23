import { db } from '@/db';
import { scheduleSync, setSyncedSetting } from '@/sync';
import {
  SYNCED_PI_COLONY_CUSTOMS_KEY,
  SYNCED_PI_CUSTOMS_KEY,
  parseColonyCustoms,
  parseCustomsOverrides,
  withColonyCustoms,
  withCustomsOverride,
  withoutCustomsOverride,
} from '../customsOverride';

const rateOf = (percent: number | null) => (percent === null ? null : percent / 100);

const syncSettings = (characterId: number) =>
  scheduleSync(characterId, { collections: ['settings'] });

export async function writeColonyCustoms(
  characterId: number,
  planetId: number,
  percent: number | null
): Promise<void> {
  const stored = await db.settings.get(SYNCED_PI_COLONY_CUSTOMS_KEY);
  const all = parseColonyCustoms(stored?.value);
  await setSyncedSetting(
    SYNCED_PI_COLONY_CUSTOMS_KEY,
    withColonyCustoms(all, characterId, planetId, rateOf(percent))
  );
  await syncSettings(characterId);
}

export async function writeSystemCustoms(
  characterId: number,
  systemId: number,
  percent: number | null
): Promise<void> {
  const stored = await db.settings.get(SYNCED_PI_CUSTOMS_KEY);
  const system = parseCustomsOverrides(stored?.value);
  const rate = rateOf(percent);
  await setSyncedSetting(
    SYNCED_PI_CUSTOMS_KEY,
    rate === null
      ? withoutCustomsOverride(system, systemId)
      : withCustomsOverride(system, systemId, rate)
  );
  await syncSettings(characterId);
}
