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

export function usePiScope() {
  const showedAlts = useShowAltColonies((state) => state.value);
  const storesHydrated = useHydratedStore(
    useShowAltColonies,
    useCharacterFilterPicks,
    useDefaultCharacterFilter
  );
  const remembered = useRememberedCharacterFilter<typeof SCOPE_PARAMS>(
    'planetaryIndustry',
    'scope',
    showedAlts ? 'all' : undefined
  );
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
