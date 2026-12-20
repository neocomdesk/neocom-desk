import {
  FACILITY_KIND_BY_STRUCTURE_TYPE_ID,
  FACILITY_PRESETS,
  type FacilityKind,
} from '@/engine/industry/types';

export function manufacturingPresetOf(typeId: number | undefined): FacilityKind | undefined {
  const kind = typeId === undefined ? undefined : FACILITY_KIND_BY_STRUCTURE_TYPE_ID[typeId];
  return kind && FACILITY_PRESETS[kind].activity === 'manufacturing' ? kind : undefined;
}
