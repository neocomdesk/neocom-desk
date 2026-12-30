import { MAX_SLOTS_PER_CATEGORY } from './fittingShare';
import type { FittingModule } from './types';

const COMMAND_BURST_GROUP = 1770;

export interface RunningModules {
  slots: number[];
  modules: number[];
}

export interface ModuleEffect<Kind extends string = string> extends RunningModules {
  kind: Kind;
}

export type EffectPreview<Kind extends string = string> = Partial<Record<Kind, boolean>>;

export type PlacedModule = Pick<FittingModule, 'slot' | 'slotIndex' | 'typeId'>;

export function effectSeconds(groupId: number | undefined): number {
  return groupId === COMMAND_BURST_GROUP ? 17 : 12;
}

export function activeModules(
  modules: readonly Pick<FittingModule, keyof PlacedModule | 'state'>[]
): PlacedModule[] {
  return modules
    .filter(({ state }) => state === 'active' || state === 'overload')
    .map(({ slot, slotIndex, typeId }) => ({ slot, slotIndex, typeId }));
}

export function runningModules(active: readonly PlacedModule[]): RunningModules {
  return {
    slots: active
      .filter(({ slot, slotIndex }) => slot === 'high' && slotIndex < MAX_SLOTS_PER_CATEGORY)
      .map(({ slotIndex }) => slotIndex),
    modules: [...new Set(active.map(({ typeId }) => typeId))],
  };
}

const samePlace = (a: PlacedModule) => (b: PlacedModule) =>
  a.slot === b.slot && a.slotIndex === b.slotIndex && a.typeId === b.typeId;

export function stillActive<Module extends PlacedModule>(
  modules: readonly Module[],
  active: readonly PlacedModule[]
): Module[] {
  return modules.filter((module) => active.some(samePlace(module)));
}

export function sinceSeen(seen: readonly PlacedModule[], active: readonly PlacedModule[]) {
  const left = seen.filter((module) => !active.some(samePlace(module)));
  const known: PlacedModule[] = [];
  const started: PlacedModule[] = [];
  for (const module of active) {
    const movedFrom = left.findIndex(({ typeId }) => typeId === module.typeId);
    if (seen.some(samePlace(module))) known.push(module);
    else if (movedFrom >= 0) {
      left.splice(movedFrom, 1);
      known.push(module);
    } else started.push(module);
  }
  return { known, started };
}

export function effectIsOn<Kind extends string>(
  { kind, slots, modules }: ModuleEffect<Kind>,
  running: RunningModules,
  preview: EffectPreview<Kind>,
  highSlots: readonly (number | null)[]
): boolean {
  const onTurrets = new Set(slots.map((slot) => highSlots[slot]));
  const fitted =
    slots.some((slot) => running.slots.includes(slot)) ||
    modules.some((typeId) => !onTurrets.has(typeId) && running.modules.includes(typeId));
  return preview[kind] ?? fitted;
}

export function previewedModules<Kind extends string>(
  effects: readonly ModuleEffect<Kind>[],
  running: RunningModules,
  preview: EffectPreview<Kind>
): RunningModules {
  if (Object.keys(preview).length === 0) return running;
  const kept = (list: 'slots' | 'modules') =>
    effects.flatMap((effect) => {
      const on = preview[effect.kind];
      if (on === undefined) return effect[list].filter((id) => running[list].includes(id));
      return on ? effect[list] : [];
    });
  return { slots: kept('slots'), modules: kept('modules') };
}
