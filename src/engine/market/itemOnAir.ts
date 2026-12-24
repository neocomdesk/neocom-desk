import { DOGMA_ATTRIBUTE } from '../fittings/types';
import type { AttributeSection, ResistLayer } from './itemAttributeSections';
import type { DisplayAttribute } from './itemAttributes';

export interface HullOnAir {
  slots: { high: number; medium: number; low: number } | 'subsystems';
  mounts: DisplayAttribute[];
  resists: ResistLayer[];
  flight: DisplayAttribute[];
}

const RIG_SLOTS = 1154;
const MOUNT_IDS: readonly number[] = [
  RIG_SLOTS,
  DOGMA_ATTRIBUTE.turretHardpoints,
  DOGMA_ATTRIBUTE.launcherHardpoints,
];

const FLIGHT_IDS: readonly number[] = [
  DOGMA_ATTRIBUTE.maxVelocity,
  DOGMA_ATTRIBUTE.signatureRadius,
  DOGMA_ATTRIBUTE.maxTargetRange,
  DOGMA_ATTRIBUTE.droneCapacity,
];

const META_LEVEL = 633;
const TECH_LEVEL = 422;
const OFF_AIR_IDS = new Set([META_LEVEL, TECH_LEVEL]);
const OFF_AIR_CATEGORIES = new Set(['Structure', 'Heat', 'Required Skills', 'Other']);

export function hullOnAir(sections: readonly AttributeSection[]): HullOnAir {
  const byId = new Map(
    sections.flatMap((section) =>
      section.kind === 'group' ? section.group.attributes.map((a) => [a.attributeId, a]) : []
    ) as [number, DisplayAttribute][]
  );
  const nonZero = (ids: readonly number[]) =>
    ids.flatMap((id) => {
      const attribute = byId.get(id);
      return attribute && attribute.value !== 0 ? [attribute] : [];
    });
  const count = (id: number) => byId.get(id)?.value ?? 0;
  return {
    slots: byId.get(DOGMA_ATTRIBUTE.hiSlots)?.fromSubsystems
      ? 'subsystems'
      : {
          high: count(DOGMA_ATTRIBUTE.hiSlots),
          medium: count(DOGMA_ATTRIBUTE.medSlots),
          low: count(DOGMA_ATTRIBUTE.lowSlots),
        },
    mounts: nonZero(MOUNT_IDS),
    resists: sections.flatMap((section) => (section.kind === 'resists' ? section.layers : [])),
    flight: nonZero(FLIGHT_IDS),
  };
}

export function itemOnAir(sections: readonly AttributeSection[]): AttributeSection[] {
  const kept = sections.flatMap((section): AttributeSection[] => {
    if (section.kind === 'resists') return [section];
    const { category } = section.group;
    const attributes = section.group.attributes.filter(
      (a) => (a.value !== 0 || a.displayValue !== undefined) && !OFF_AIR_IDS.has(a.attributeId)
    );
    if (OFF_AIR_CATEGORIES.has(category) || attributes.length === 0) return [];
    return [{ kind: 'group', group: { category, attributes } }];
  });
  const isFitting = (section: AttributeSection) =>
    section.kind === 'group' && section.group.category === 'Fitting';
  return [...kept.filter((s) => !isFitting(s)), ...kept.filter(isFitting)];
}
