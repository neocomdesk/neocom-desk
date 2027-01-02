import {
  blocksCloaking,
  stormsBySystem,
  type MetaliminalStorm,
  type SystemStorm,
} from '@/engine/starMap/metaliminalStorms';
import { EVE_SCOUT_STORM_CACHE_MS, loadMetaliminalStorms } from '@/lib/eveScout';
import { formatList } from '@/lib/listFormat';
import type { Translate } from '@/lib/translate';
import { useWindowedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { loadJumpGraph } from '@/sde/jumpGraph';

export interface StormReach {
  values: ReadonlyMap<number, readonly SystemStorm[]>;
  fetchedAt: Date;
}

export async function loadStormReach(): Promise<StormReach> {
  const [result, graph] = await Promise.all([loadMetaliminalStorms(), loadJumpGraph()]);
  if (result.kind !== 'ok') throw new Error('EVE-Scout is unavailable');
  if (!graph) throw new Error('The stargate map is unavailable');
  return { values: stormsBySystem(result.storms, graph), fetchedAt: result.fetchedAt };
}

export function useStormReach(on: boolean): AsyncLoad<StormReach> {
  return useWindowedLoad(on ? 'metaliminalStorms' : null, loadStormReach, EVE_SCOUT_STORM_CACHE_MS);
}

export function stormType(storm: MetaliminalStorm, t: Translate): string {
  return storm.kind ? t(`travel.storms.kind.${storm.kind}`) : storm.name;
}

function stormLabel({ storm, strength }: SystemStorm, t: Translate): string {
  const type = stormType(storm, t);
  const label = t(`travel.storms.${strength}`, { type });
  return blocksCloaking(storm) ? t('travel.storms.noCloaking', { storm: label }) : label;
}

export function stormsText(storms: readonly SystemStorm[], t: Translate): string {
  return formatList(storms.map((hit) => stormLabel(hit, t)));
}
