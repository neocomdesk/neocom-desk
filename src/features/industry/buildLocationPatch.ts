import {
  EMPTY_RIG_FIT,
  FACILITY_KIND_BY_STRUCTURE_TYPE_ID,
  FACILITY_PRESETS,
} from '@/engine/industry/types';
import type { BuildPlanRecord } from '@/db';
import type { BuildLocationOption } from './buildLocations';
import type { PilotStructure } from './pilotStructures';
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

export function pilotStructurePatch(structure: PilotStructure): PlanPatch {
  const kind =
    structure.typeId === undefined
      ? undefined
      : FACILITY_KIND_BY_STRUCTURE_TYPE_ID[structure.typeId];
  const facility = kind && FACILITY_PRESETS[kind].activity === 'manufacturing' ? kind : undefined;
  return {
    ...clearedBuildLocation,
    ...(facility
      ? {
          facility,
          buildLocationId: structure.structureId,
          buildLocationName: structure.name,
        }
      : {}),
    rigFit: EMPTY_RIG_FIT,
    facilityTaxPct: undefined,
  };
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
