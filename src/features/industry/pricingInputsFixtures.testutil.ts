import { NO_HAULING } from './haulingSetting';
import { DEFAULT_ASSUMED_ME } from './assumedMe';
import type { BuildPlanPricingInputs } from './buildPlanPricingInputs';

export const PRICING_INPUTS_FIXTURE: BuildPlanPricingInputs = {
  hydrated: true,
  assumedMe: DEFAULT_ASSUMED_ME,
  profitBasis: 'sellValue',
  hauling: NO_HAULING,
  corpBlueprints: { blueprints: [], available: false, incomplete: false },
  standings: new Map(),
  bpcRows: [],
  communityRows: [],
};
