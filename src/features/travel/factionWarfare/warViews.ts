import {
  PIRATE_FACTION_IDS,
  type Insurgency,
  type PirateFaction,
} from '@/engine/factionWarfare/warfareDoc';
import { WARZONE_SIDES, type Warzone } from '@/engine/factionWarfare/warzone';

export const WARZONES = Object.keys(WARZONE_SIDES) as Warzone[];
export const PIRATES = Object.keys(PIRATE_FACTION_IDS) as PirateFaction[];
export type WarView = Warzone | PirateFaction;
export const WAR_VIEWS: readonly WarView[] = [...WARZONES, ...PIRATES];

export const isPirate = (view: WarView): view is PirateFaction => view in PIRATE_FACTION_IDS;

export const insurgencyOf = (insurgencies: readonly Insurgency[] | null, pirate: PirateFaction) =>
  insurgencies?.find((i) => i.pirateFactionId === PIRATE_FACTION_IDS[pirate]);
