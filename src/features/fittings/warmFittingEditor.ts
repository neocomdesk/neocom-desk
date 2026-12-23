import { loadDogmaEngine } from './dogmaFittingEngine';
import { loadFittingCatalogue } from './useFittingCatalogue';

export async function warmFittingEditor(): Promise<void> {
  await Promise.all([loadDogmaEngine(), loadFittingCatalogue()]);
}
