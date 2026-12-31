import {
  useCharacterFilterPicks,
  useRememberedCharacterFilter,
} from '@/features/character/characterFilterPicks';
import { characterFilterParam } from '@/features/character/characterFilterUrlParam';
import type { CharacterFilterValue } from '@/features/character/characterFilterValue';
import { useDefaultCharacterFilter } from '@/features/character/defaultCharacterFilter';
import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useRememberedUrlParams } from '@/lib/useUrlState';
import { useShowAltColonies } from './showAltColoniesPref';

const SCOPE_PARAMS = { scope: characterFilterParam('current') };

function useRememberedPiScope() {
  const showedAlts = useShowAltColonies((state) => state.value);
  return useRememberedCharacterFilter<typeof SCOPE_PARAMS>(
    'planetaryIndustry',
    'scope',
    showedAlts ? 'all' : undefined
  );
}

export function useColoniesIncludeAlts(): boolean | null {
  const { values } = useRememberedPiScope();
  const hydrated = useHydratedStore(
    useShowAltColonies,
    useCharacterFilterPicks,
    useDefaultCharacterFilter
  );
  return hydrated ? values.scope === 'all' : null;
}

export function usePiScope() {
  const storesHydrated = useHydratedStore(
    useShowAltColonies,
    useCharacterFilterPicks,
    useDefaultCharacterFilter
  );
  const remembered = useRememberedPiScope();
  const [params, setParams] = useRememberedUrlParams(SCOPE_PARAMS, remembered);
  const characterCount = useCharacterCountOrLoading();
  const offered = (characterCount ?? 0) > 1;
  return {
    allCharacters: offered && params.scope === 'all',
    hydrated: storesHydrated && characterCount !== undefined,
    offered,
    characterCount,
    changeScope: (scope: CharacterFilterValue) => setParams({ scope }),
  };
}
