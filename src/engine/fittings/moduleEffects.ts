import { MAX_SLOTS_PER_CATEGORY } from './fittingShare';
import type { FittingModule } from './types';

const CLOAK_GROUP = 330;

export interface RunningModules {
  highSlots: number[];
  modules: number[];
}

export interface ModuleEffect<Kind extends string = string> extends RunningModules {
  kind: Kind;
}

export type EffectPreview<Kind extends string = string> = Partial<Record<Kind, boolean>>;

type RunnableModule = Pick<FittingModule, 'slot' | 'slotIndex' | 'typeId' | 'state'>;

export function isCloakGroup(groupId: number | undefined): boolean {
  return groupId === CLOAK_GROUP;
}

export function runningModules(
  modules: readonly RunnableModule[],
  isCloak: (typeId: number) => boolean
): RunningModules {
  const active = modules.filter(({ state }) => state === 'active' || state === 'overload');
  const uncloaked = active.filter(({ typeId }) => !isCloak(typeId));
  const running = uncloaked.length > 0 ? uncloaked : active;
  return {
    highSlots: running
      .filter(({ slot, slotIndex }) => slot === 'high' && slotIndex < MAX_SLOTS_PER_CATEGORY)
      .map(({ slotIndex }) => slotIndex),
    modules: [...new Set(running.map(({ typeId }) => typeId))],
  };
}

export function effectIsOn<Kind extends string>(
  { kind, highSlots, modules }: ModuleEffect<Kind>,
  running: RunningModules,
  preview: EffectPreview<Kind>
): boolean {
  const fitted =
    highSlots.length > 0
      ? highSlots.some((slot) => running.highSlots.includes(slot))
      : modules.some((typeId) => running.modules.includes(typeId));
  return preview[kind] ?? fitted;
}

export function previewedModules<Kind extends string>(
  effects: readonly ModuleEffect<Kind>[],
  running: RunningModules,
  preview: EffectPreview<Kind>
): RunningModules {
  if (Object.keys(preview).length === 0) return running;
  const kept = (list: 'highSlots' | 'modules') =>
    effects.flatMap((effect) => {
      const on = preview[effect.kind];
      if (on === undefined) return effect[list].filter((id) => running[list].includes(id));
      return on ? effect[list] : [];
    });
  return { highSlots: kept('highSlots'), modules: kept('modules') };
}
