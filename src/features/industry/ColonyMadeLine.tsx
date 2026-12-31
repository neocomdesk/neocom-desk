import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { loadColonyMakers } from '@/features/pi/colonyMakers';
import { useColoniesIncludeAlts } from '@/features/pi/usePiScope';
import { formatList } from '@/lib/listFormat';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';

export function ColonyMadeLine({ typeID }: { typeID: number }) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const allCharacters = useColoniesIncludeAlts();
  const loader = useCallback(
    () => loadColonyMakers(characterId as number, allCharacters === true),
    [characterId, allCharacters]
  );
  const { data } = useKeyedLoad(
    characterId === null || allCharacters === null ? null : `${characterId}:${allCharacters}`,
    loader
  );
  const makers = data?.get(typeID);
  if (!makers) return null;
  const planets = makers.map(({ planetId, planetName, owner }) => {
    const planet = planetName ?? t('pi.planetLabel', { id: planetId });
    return owner === null ? planet : t('piShared.planetOf', { planet, character: owner });
  });
  return <span>{t('industry.makeOrBuy.coloniesMake', { planets: formatList(planets) })}</span>;
}
