import type { Translate } from '@/lib/translate';
import { commodityName } from '../goalPlannerFormat';
import type { GoalPlannerSnapshot } from '../goalPlannerSnapshot';
import type { PlanNames } from './planPage';

type Named = Pick<GoalPlannerSnapshot, 'planetNames' | 'owners'>;

const plainName = ({ planetNames, owners }: Named, id: number, t: Translate): string =>
  planetNames.get(id) ?? t('pi.planetLabel', { id: owners?.get(id)?.planetId ?? id });

export function planetNamer(snapshot: Named, characterId: number, t: Translate) {
  return (id: number): string => {
    const planet = plainName(snapshot, id, t);
    const owner = snapshot.owners?.get(id);
    return owner && owner.characterId !== characterId
      ? t('piShared.planetOf', { planet, character: owner.characterName })
      : planet;
  };
}

export function planNames(
  snapshot: GoalPlannerSnapshot,
  characterId: number,
  t: Translate
): PlanNames {
  return {
    type: (typeId) => commodityName(typeId, snapshot.pi),
    planet: planetNamer(snapshot, characterId, t),
    colony: (id) => ({
      planet: plainName(snapshot, id, t),
      character: snapshot.owners?.get(id)?.characterName ?? null,
    }),
    system: (id) => snapshot.systemNames.get(id) ?? t('piShared.systemLabel', { id }),
  };
}
