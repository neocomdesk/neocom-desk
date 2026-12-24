import {
  PIRATE_FACTION_IDS,
  type Insurgency,
  type PirateFaction,
} from '@/engine/factionWarfare/warfareDoc';
import { heldCount, WARZONE_SIDES, type Warzone } from '@/engine/factionWarfare/warzone';
import type { FwSystemState } from '@/engine/starMap/fwNearest';
import { FW_COLORS } from '@/engine/starMap/layerScales';
import type { DataTableColumn } from '@/components/ui';

export const WARZONES = Object.keys(WARZONE_SIDES) as Warzone[];
export const PIRATES = Object.keys(PIRATE_FACTION_IDS) as PirateFaction[];
export type WarView = Warzone | PirateFaction;
export const WAR_VIEWS: readonly WarView[] = [...WARZONES, ...PIRATES];

export const isPirate = (view: WarView): view is PirateFaction => view in PIRATE_FACTION_IDS;

export const insurgencyOf = (insurgencies: readonly Insurgency[] | null, pirate: PirateFaction) =>
  insurgencies?.find((i) => i.pirateFactionId === PIRATE_FACTION_IDS[pirate]);

export const warScore = (zone: Warzone, systems: ReadonlyMap<number, FwSystemState> | null) =>
  WARZONE_SIDES[zone].map((faction) => ({
    faction,
    color: FW_COLORS[faction],
    held: systems ? heldCount(systems, faction) : 0,
  }));

export const unsortable = <T>(columns: DataTableColumn<T>[]): DataTableColumn<T>[] =>
  columns.map((column) => ({ ...column, sortValue: undefined }));
