import { loadFittingSlots, loadMutaplasmids, loadTypeEffects, loadTypes } from '@/sde/loadSde';
import { loadMarketGroups, loadMarketTypes, loadVariations } from '@/sde/loadMarketSde';
import { downloadDogmaEngine } from './dogmaEngineLoader';

export async function warmFittingEditor(): Promise<void> {
  await Promise.all([
    downloadDogmaEngine(),
    loadTypes(),
    loadFittingSlots(),
    loadTypeEffects(),
    loadMutaplasmids(),
    loadMarketTypes(),
    loadMarketGroups(),
    loadVariations(),
  ]);
}
