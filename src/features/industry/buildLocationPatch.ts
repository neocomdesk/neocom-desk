import { EMPTY_RIG_FIT, FACILITY_PRESETS } from '@/engine/industry/types';
import { securityBand } from '@/engine/securityStatus';
import type { BuildPlanRecord } from '@/db';
import type { BuildLocationOption } from './buildLocations';
import { manufacturingPresetOf } from './pilotStructurePreset';
import type { NearbyCostIndex } from './useCheaperNearbySystems';
import { clearedBuildLocation, type PlanPatch } from './planPatch';

type BuildLocationPatch = Pick<
  BuildPlanRecord,
  'facility' | 'security' | 'buildSystemId' | 'buildSystemName' | 'buildLocationId'
> &
  Partial<Pick<BuildPlanRecord, 'rigFit' | 'facilityTaxPct' | 'buildLocationName'>>;

export function buildLocationPatch(option: BuildLocationOption): BuildLocationPatch {
  return {
    facility: option.facility,
    security: option.security,
    buildSystemId: option.systemId,
    buildSystemName: option.systemName,
    buildLocationId: option.structureId,
    buildLocationName: option.name ?? undefined,
    ...(FACILITY_PRESETS[option.facility].structure
      ? {}
      : { rigFit: EMPTY_RIG_FIT, facilityTaxPct: undefined }),
  };
}

export function cheaperNearbyPatch(row: NearbyCostIndex): PlanPatch | null {
  const moved: PlanPatch = {
    buildSystemId: row.id,
    buildSystemName: row.name,
    ...clearedBuildLocation,
    security: securityBand(row.security),
  };
  const fresh: PlanPatch = { rigFit: EMPTY_RIG_FIT, facilityTaxPct: undefined };
  if (row.structure) {
    const facility = manufacturingPresetOf(row.structure.typeId);
    if (!facility) return null;
    return {
      ...moved,
      ...fresh,
      facility,
      buildLocationId: row.structure.structureId,
      buildLocationName: row.structure.name,
    };
  }
  return row.npcStation ? { ...moved, ...fresh, facility: 'npcStation' } : moved;
}

type ReactionBuildLocationPatch = Pick<
  BuildPlanRecord,
  'reactionFacility' | 'reactionSecurity' | 'reactionBuildSystemId' | 'reactionBuildLocationId'
> &
  Partial<
    Pick<
      BuildPlanRecord,
      'reactionRigFit' | 'reactionBuildSystemName' | 'reactionBuildLocationName'
    >
  >;

export function reactionBuildLocationPatch(
  option: BuildLocationOption
): ReactionBuildLocationPatch {
  return {
    reactionFacility: option.facility,
    reactionSecurity: option.security,
    reactionBuildSystemId: option.systemId,
    reactionBuildSystemName: option.systemName,
    reactionBuildLocationId: option.structureId,
    reactionBuildLocationName: option.name ?? undefined,
  };
}
