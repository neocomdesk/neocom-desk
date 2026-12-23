import type { PlanetType } from '@/engine/pi/goalTypes';
import type { RecipeRank } from '@/engine/pi/planRecipes';
import type { TradeHub } from '@/market/hubs';
import type { ColonyScope } from '../colonyOwners';
import type { GoalPlannerSnapshot } from '../goalPlannerSnapshot';
import type { PiNames } from '../piText';

export type PlanOverlay =
  | { kind: 'chain'; typeId: number }
  | { kind: 'planet'; type: PlanetType }
  | { kind: 'how'; recipe: RecipeRank }
  | { kind: 'customs' }
  | { kind: 'product' };

export interface PlanNames extends PiNames {
  system: (systemId: number) => string;
  colony: (planetId: number) => { planet: string; character: string | null };
}

export interface PlanPage {
  characterId: number;
  scope: ColonyScope;
  snapshot: GoalPlannerSnapshot;
  names: PlanNames;
  hub: TradeHub;
  buybackPct: number | null;
  priced: boolean;
  show: (overlay: PlanOverlay) => void;
  planProduct: (typeId: number) => void;
}
