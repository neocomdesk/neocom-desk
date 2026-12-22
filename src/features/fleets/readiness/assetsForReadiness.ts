import { loadGrantedScopes } from '@/app/grantedScopes';
import type { ReadinessAsset } from '@/engine/fleets/readiness';
import { loadCharacterAssets } from '@/features/assets/assets';
import { placeLabel } from '@/features/assets/placeLabel';
import type { Translate } from '@/lib/translate';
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
  placeType: string,
  t: Translate
): Promise<string> {
  if (placeType === 'solar_system') {
    const system = await lookupSolarSystem(placeId);
    return placeLabel('solar_system', placeId, system?.name, t);
  }
  const kind = placeType === 'station' ? 'station' : 'structure';
  const { name } = await resolvePlace({ locationId: placeId, kind, characterId }, undefined, {
    systemId: false,
    settle: true,
  });
  return placeLabel(kind === 'station' ? 'station' : 'other', placeId, name, t);
}
