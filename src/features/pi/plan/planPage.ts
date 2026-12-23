import type { PlanetType } from '@/engine/pi/goalTypes';
import type { RecipeRank } from '@/engine/pi/planRecipes';
import type { TradeHub } from '@/market/hubs';
import type { GoalPlannerSnapshot } from '../goalPlannerSnapshot';

export type PlanOverlay =
  | { kind: 'chain'; typeId: number }
  | { kind: 'planet'; type: PlanetType }
  | { kind: 'how'; recipe: RecipeRank }
  | { kind: 'customs' }
  | { kind: 'product' };

export interface PlanNames {
  type: (typeId: number) => string;
  planet: (planetId: number) => string;
  system: (systemId: number) => string;
}

export interface PlanPage {
  characterId: number;
  snapshot: GoalPlannerSnapshot;
  names: PlanNames;
  hub: TradeHub;
  buybackPct: number | null;
  priced: boolean;
  show: (overlay: PlanOverlay) => void;
  planProduct: (typeId: number) => void;
}
