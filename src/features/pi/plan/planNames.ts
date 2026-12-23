import type { Translate } from '@/lib/translate';
import { commodityName } from '../goalPlannerFormat';
import type { GoalPlannerSnapshot } from '../goalPlannerSnapshot';
import type { PlanNames } from './planPage';

export function planNames(snapshot: GoalPlannerSnapshot, t: Translate): PlanNames {
  return {
    type: (typeId) => commodityName(typeId, snapshot.pi),
    planet: (id) => snapshot.planetNames.get(id) ?? t('pi.planetLabel', { id }),
    system: (id) => snapshot.systemNames.get(id) ?? t('piShared.systemLabel', { id }),
  };
}
