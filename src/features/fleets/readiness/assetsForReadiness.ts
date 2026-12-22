import { loadGrantedScopes } from '@/app/grantedScopes';
import type { ReadinessAsset } from '@/engine/fleets/readiness';
import { loadCharacterAssets } from '@/features/assets/assets';
import { resolvePlace } from '@/features/places/resolve';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { lookupSolarSystem } from '@/sde/solarSystems';

export type AssetProblem = 'scope' | 'missing' | 'truncated' | 'stale';

export type AssetRead =
  { ok: true; assets: ReadinessAsset[]; at: number } | { ok: false; problem: AssetProblem };

export async function readAssets(characterId: number): Promise<AssetRead> {
  const held = await loadGrantedScopes(characterId);
  const lacks = requiredScopesForEndpoints(['getCharacterAssets']).some((s) => !held.has(s));
  if (lacks) return { ok: false, problem: 'scope' };
  const { cached, needsReauth } = await loadCharacterAssets(characterId);
  if (needsReauth) return { ok: false, problem: 'scope' };
  if (!cached) return { ok: false, problem: 'missing' };
  if (cached.truncated) return { ok: false, problem: 'truncated' };
  if (cached.fromCache && (cached.expiresAt?.getTime() ?? 0) <= Date.now()) {
    return { ok: false, problem: 'stale' };
  }
  return { ok: true, assets: cached.data, at: cached.fetchedAt.getTime() };
}

export async function placeNameOf(
  characterId: number,
  placeId: number,
  placeType: string
): Promise<string | null> {
  if (placeType === 'solar_system') return (await lookupSolarSystem(placeId))?.name ?? null;
  const { name } = await resolvePlace(
    { locationId: placeId, kind: placeType === 'station' ? 'station' : 'structure', characterId },
    undefined,
    { systemId: false, settle: true }
  );
  return name;
}
