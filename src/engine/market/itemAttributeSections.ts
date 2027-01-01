import { displayAttributeValue } from '../fittings/attributeUnits';
import { DOGMA_ATTRIBUTE, type Resonances } from '../fittings/types';
import {
  groupItemAttributes,
  type AttributeDictionary,
  type AttributeGroup,
  type DisplayAttribute,
  type AttributeReferenceNames,
  type GroupItemAttributesOptions,
  type RawDogmaAttribute,
} from './itemAttributes';

export type ItemKind = 'hull' | 'module' | 'other';

const SLOT_EFFECT_IDS = new Set([11, 12, 13, 2663, 3772]);

const RACK_SIZE_ATTRIBUTE_IDS = new Set<number>([
  DOGMA_ATTRIBUTE.hiSlots,
  DOGMA_ATTRIBUTE.medSlots,
  DOGMA_ATTRIBUTE.lowSlots,
]);

const SUBSYSTEM_SET_ATTRIBUTE_IDS = new Set<number>([
  ...RACK_SIZE_ATTRIBUTE_IDS,
  DOGMA_ATTRIBUTE.turretHardpoints,
  DOGMA_ATTRIBUTE.launcherHardpoints,
  DOGMA_ATTRIBUTE.droneBandwidth,
  DOGMA_ATTRIBUTE.droneCapacity,
]);

export function itemKindOf(
  dogmaAttributes: readonly RawDogmaAttribute[] | undefined,
  dogmaEffects: readonly { effect_id: number }[] | undefined
): ItemKind {
  if (dogmaAttributes?.some((a) => RACK_SIZE_ATTRIBUTE_IDS.has(a.attribute_id))) return 'hull';
  if (dogmaEffects?.some((e) => SLOT_EFFECT_IDS.has(e.effect_id))) return 'module';
  return 'other';
}

const ZERO_IS_NOISE_IDS: ReadonlySet<number> = new Set([
  3, 4, 15, 38, 49, 70, 114, 116, 117, 118, 188, 208, 209, 210, 211, 2045, 2112, 2113, 2114, 2115,
  2253,
]);

const SKILL_LEVEL_NOISE_IDS: ReadonlySet<number> = new Set([1212]);
const DIRECTIONAL_SCAN_RANGE_ID = 5796;
const UNLIMITED_RANGE = 1e12;
const DAMAGE_IDS: ReadonlySet<number> = new Set([114, 116, 117, 118]);

function isNoise({ attribute_id, value }: RawDogmaAttribute): boolean {
  if (SKILL_LEVEL_NOISE_IDS.has(attribute_id)) return true;
  if (attribute_id === DIRECTIONAL_SCAN_RANGE_ID) return value >= UNLIMITED_RANGE;
  return value === 0 && ZERO_IS_NOISE_IDS.has(attribute_id);
}

function mergeRepeatedNames(group: AttributeGroup): AttributeGroup {
  const attributes: DisplayAttribute[] = [];
  const seen = new Map<string, number>();
  for (const attribute of group.attributes) {
    const at = attribute.displayValue === undefined ? undefined : seen.get(attribute.name);
    if (at === undefined) {
      if (attribute.displayValue !== undefined) seen.set(attribute.name, attributes.length);
      attributes.push(attribute);
      continue;
    }
    const first = attributes[at]!;
    attributes[at] = {
      ...first,
      displayValue: `${first.displayValue}, ${attribute.displayValue}`,
    };
  }
  return { ...group, attributes };
}

function nameDamageGroup(group: AttributeGroup): AttributeGroup {
  return group.attributes.some((a) => DAMAGE_IDS.has(a.attributeId))
    ? { ...group, category: 'Damage' }
    : group;
}

export const KEY_FIGURES = 'Key figures';

const HULL_KEY_IDS = [14, 13, 12, 1154, 101, 102, 48, 11, 37, 283, 1271];
const FEWEST_HULL_FIGURES = 2;
const ITEM_LEAD_IDS = [
  114, 118, 117, 116, 64, 51, 54, 158, 160, 654, 653, 281, 68, 84, 77, 90, 97, 103, 105, 20, 73, 37,
  1272, 204,
];
const ITEM_FITTING_IDS = [50, 30, 6];
const HULL_BODY_IDS = [4, 9, 109, 110, 111, 113, 161];
const TIER_AND_SKILL_IDS = [422, 633, 790];
const OVERLOAD_IDS = [
  1181, 1205, 1206, 1208, 1210, 1222, 1223, 1225, 1226, 1230, 1231, 1486, 1935, 1936, 1937, 6543,
  6545,
];
const BOILERPLATE_IDS: ReadonlySet<number> = new Set([
  ...HULL_BODY_IDS,
  ...TIER_AND_SKILL_IDS,
  ...OVERLOAD_IDS,
]);
const BOILERPLATE_CATEGORIES: ReadonlySet<string> = new Set(['Heat', 'Required Skills']);

function keyAttributes(sections: readonly AttributeSection[], kind: ItemKind): DisplayAttribute[] {
  const groups = sections.flatMap((s) => (s.kind === 'group' ? [s.group] : []));
  const byId = new Map(groups.flatMap((g) => g.attributes.map((a) => [a.attributeId, a] as const)));
  const pick = (ids: readonly number[]) => ids.flatMap((id) => byId.get(id) ?? []);
  if (kind === 'hull') {
    const figures = pick(HULL_KEY_IDS);
    return figures.length < FEWEST_HULL_FIGURES ? [] : figures;
  }
  const placed = new Set([...ITEM_LEAD_IDS, ...ITEM_FITTING_IDS]);
  const others = groups
    .filter((g) => !BOILERPLATE_CATEGORIES.has(g.category))
    .flatMap((g) => g.attributes)
    .filter((a) => !placed.has(a.attributeId) && !BOILERPLATE_IDS.has(a.attributeId));
  return [...pick(ITEM_LEAD_IDS), ...others, ...pick(ITEM_FITTING_IDS)];
}

export function splitKeyFigures(
  sections: readonly AttributeSection[],
  kind: ItemKind
): { key: AttributeSection[]; rest: AttributeSection[] } {
  const attributes = keyAttributes(sections, kind);
  if (attributes.length === 0) return { key: [], rest: [...sections] };
  const lifted = new Set(attributes.map((a) => a.attributeId));
  const rest: AttributeSection[] = [];
  const key: AttributeSection[] = [{ kind: 'group', group: { category: KEY_FIGURES, attributes } }];
  for (const section of sections) {
    if (section.kind === 'resists') {
      key.push(section);
      continue;
    }
    const left = section.group.attributes.filter((a) => !lifted.has(a.attributeId));
    if (left.length > 0) {
      rest.push({ kind: 'group', group: { ...section.group, attributes: left } });
    }
  }
  return { key, rest };
}

export type ResistLayerKind = 'shield' | 'armor' | 'hull';

export interface ResistLayer {
  layer: ResistLayerKind;
  hp: number | null;
  resonances: Resonances;
  skilled?: { hp: number | null; resonances: Resonances };
}

export const LAYER_ATTRIBUTES: ReadonlyArray<{
  layer: ResistLayerKind;
  hp: number;
  resonances: Readonly<Record<keyof Resonances, number>>;
}> = [
  {
    layer: 'shield',
    hp: DOGMA_ATTRIBUTE.shieldCapacity,
    resonances: {
      emResonance: DOGMA_ATTRIBUTE.shieldEmResonance,
      thermalResonance: DOGMA_ATTRIBUTE.shieldThermalResonance,
      kineticResonance: DOGMA_ATTRIBUTE.shieldKineticResonance,
      explosiveResonance: DOGMA_ATTRIBUTE.shieldExplosiveResonance,
    },
  },
  {
    layer: 'armor',
    hp: DOGMA_ATTRIBUTE.armorHp,
    resonances: {
      emResonance: DOGMA_ATTRIBUTE.armorEmResonance,
      thermalResonance: DOGMA_ATTRIBUTE.armorThermalResonance,
      kineticResonance: DOGMA_ATTRIBUTE.armorKineticResonance,
      explosiveResonance: DOGMA_ATTRIBUTE.armorExplosiveResonance,
    },
  },
  {
    layer: 'hull',
    hp: DOGMA_ATTRIBUTE.hullHp,
    resonances: {
      emResonance: DOGMA_ATTRIBUTE.hullEmResonance,
      thermalResonance: DOGMA_ATTRIBUTE.hullThermalResonance,
      kineticResonance: DOGMA_ATTRIBUTE.hullKineticResonance,
      explosiveResonance: DOGMA_ATTRIBUTE.hullExplosiveResonance,
    },
  },
];

export type AttributeSection =
  { kind: 'group'; group: AttributeGroup } | { kind: 'resists'; layers: ResistLayer[] };

const RESISTS = Symbol('resists');
type Slot = string | typeof RESISTS;

const ORDER: Readonly<
  Record<
    ItemKind,
    { lead: readonly Slot[]; rest: 'alphabetical' | 'largest'; tail: readonly Slot[] }
  >
> = {
  hull: {
    lead: [
      'Fitting',
      RESISTS,
      'Shield',
      'Armor',
      'Structure',
      'Capacitor',
      'Targeting',
      'Speed and Travel',
      'Drones',
      'Fighter Attributes',
      'Fighter Abilities',
      'Hangars & Bays',
    ],
    rest: 'alphabetical',
    tail: ['Heat', 'Required Skills', 'Other', 'Miscellaneous'],
  },
  module: {
    lead: ['Fitting', RESISTS, 'Damage'],
    rest: 'largest',
    tail: ['Capacitor', 'Heat', 'Structure', 'Required Skills', 'Other', 'Miscellaneous'],
  },
  other: {
    lead: ['Damage'],
    rest: 'largest',
    tail: [
      RESISTS,
      'Shield',
      'Armor',
      'Structure',
      'Heat',
      'Required Skills',
      'Other',
      'Miscellaneous',
    ],
  },
};

export interface ItemAttributeSectionsOptions extends GroupItemAttributesOptions {
  kind: ItemKind;
}

function resistLayers(
  values: ReadonlyMap<number, number>,
  kind: ItemKind,
  omit: ReadonlySet<number> | undefined
): { layers: ResistLayer[]; used: number[] } {
  const layers: ResistLayer[] = [];
  const used: number[] = [];
  const has = (id: number) => values.has(id) && !omit?.has(id);
  for (const { layer, hp, resonances } of LAYER_ATTRIBUTES) {
    const ids = Object.values(resonances);
    if (!ids.every(has)) continue;
    const withHp = kind !== 'module' && has(hp);
    layers.push({
      layer,
      hp: withHp ? values.get(hp)! : null,
      resonances: {
        emResonance: values.get(resonances.emResonance)!,
        thermalResonance: values.get(resonances.thermalResonance)!,
        kineticResonance: values.get(resonances.kineticResonance)!,
        explosiveResonance: values.get(resonances.explosiveResonance)!,
      },
    });
    used.push(...ids, ...(withHp ? [hp] : []));
  }
  return { layers, used };
}

function markSubsystemSet(group: AttributeGroup): AttributeGroup {
  return {
    ...group,
    attributes: group.attributes.map((attribute) =>
      attribute.value === 0 && SUBSYSTEM_SET_ATTRIBUTE_IDS.has(attribute.attributeId)
        ? { ...attribute, fromSubsystems: true }
        : attribute
    ),
  };
}

export function itemAttributeSections(
  dogmaAttributes: readonly RawDogmaAttribute[] | undefined,
  dictionary: AttributeDictionary,
  names: AttributeReferenceNames = {},
  options: ItemAttributeSectionsOptions
): AttributeSection[] {
  const values = new Map((dogmaAttributes ?? []).map((a) => [a.attribute_id, a.value]));
  const { layers, used } = resistLayers(values, options.kind, options.omitAttributeIds);
  const takesSubsystems = (values.get(DOGMA_ATTRIBUTE.subsystemSlots) ?? 0) > 0;
  const shown = dogmaAttributes?.filter((attribute) => !isNoise(attribute));
  const groups = groupItemAttributes(shown, dictionary, names, {
    ...options,
    omitAttributeIds: new Set([...(options.omitAttributeIds ?? []), ...used]),
  }).map((group) => {
    const named = nameDamageGroup(mergeRepeatedNames(group));
    return takesSubsystems ? markSubsystemSet(named) : named;
  });

  const byCategory = new Map(groups.map((g) => [g.category, g]));
  const { lead, rest, tail } = ORDER[options.kind];
  const placed = new Set<Slot>([...lead, ...tail]);
  const middle = groups
    .filter((g) => !placed.has(g.category))
    .sort((a, b) =>
      rest === 'largest'
        ? b.attributes.length - a.attributes.length || a.category.localeCompare(b.category)
        : a.category.localeCompare(b.category)
    )
    .map((g) => g.category);

  const sections: AttributeSection[] = [];
  for (const slot of [...lead, ...middle, ...tail]) {
    if (slot === RESISTS) {
      if (layers.length > 0) sections.push({ kind: 'resists', layers });
      continue;
    }
    const group = byCategory.get(slot);
    if (group) sections.push({ kind: 'group', group });
  }
  return sections;
}

function same(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

export function withSkilledValues(
  sections: readonly AttributeSection[],
  skilled: ReadonlyMap<number, number>
): AttributeSection[] {
  if (skilled.size === 0) return [...sections];
  return sections.map((section) => {
    if (section.kind === 'group') {
      const attributes = section.group.attributes.map((attribute) => {
        const raw = skilled.get(attribute.attributeId);
        if (raw === undefined || attribute.displayValue !== undefined) return attribute;
        const { value } = displayAttributeValue(raw, attribute.unitId, attribute.unit);
        return same(value, attribute.value) ? attribute : { ...attribute, skilledValue: value };
      });
      return { kind: 'group', group: { ...section.group, attributes } };
    }
    const layers = section.layers.map((layer) => {
      const ids = LAYER_ATTRIBUTES.find((entry) => entry.layer === layer.layer);
      if (!ids) return layer;
      const hp = layer.hp === null ? null : (skilled.get(ids.hp) ?? layer.hp);
      const keys = Object.keys(ids.resonances) as (keyof Resonances)[];
      const resonances = { ...layer.resonances };
      for (const key of keys) resonances[key] = skilled.get(ids.resonances[key]) ?? resonances[key];
      const changed =
        (hp !== null && layer.hp !== null && !same(hp, layer.hp)) ||
        keys.some((key) => !same(resonances[key], layer.resonances[key]));
      return changed ? { ...layer, skilled: { hp, resonances } } : layer;
    });
    return { kind: 'resists', layers };
  });
}
