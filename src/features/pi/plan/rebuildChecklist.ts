import type { RebuildPick } from '@/engine/pi/planAdvice';
import type { PiFactoryKind, PiData, PiPinKind } from '@/sde/types';
import { colonyKey, type ColonyScope } from '../colonyOwners';
import type { ColonySetup } from '../planAdvice/types';

export type RebuildStageId = 'make-room' | 'extract' | 'build' | 'connect';

export type RebuildItem = { id: string } & (
  | { kind: 'command-center'; fromLevel: number; toLevel: number }
  | { kind: 'remove'; pin: PiPinKind; count: number; typeIds: number[] }
  | { kind: 'move-extractor' | 'add-extractor'; typeId: number; count: number }
  | { kind: 'place'; pin: PiPinKind; count: number }
  | { kind: 'factory'; typeId: number; facility: PiFactoryKind; count: number }
  | { kind: 'route'; typeIds: number[]; toTypeId: number | null }
);

type Unticked = RebuildItem extends infer Item
  ? Item extends unknown
    ? Omit<Item, 'id'>
    : never
  : never;

export interface RebuildStage {
  stage: RebuildStageId;
  items: RebuildItem[];
}

const TICK_PREFIX = 'rebuild';

export type ChangePick = Extract<RebuildPick, { status: 'change' }>;

export function rebuildTickPrefix(scope: ColonyScope, planetId: number, target: number): string {
  return `${TICK_PREFIX}:${scope.keyOf(planetId)}:${target}:`;
}

export function pruneRebuildTicks(
  ticked: readonly string[],
  scope: ColonyScope,
  colonies: readonly { planetId: number; setup: Pick<ColonySetup, 'factories'> }[],
  liveIds: ReadonlySet<string>,
  notRead: ReadonlySet<number> = new Set()
): string[] {
  const makes = new Map(
    colonies.map((colony) => [
      scope.keyOf(colony.planetId),
      new Set(colony.setup.factories.map((line) => line.typeId)),
    ])
  );
  const notReadKeys = new Set([...notRead].map(scope.keyOf));
  return ticked.filter((id) => {
    if (liveIds.has(id)) return true;
    const [kind, pilot, planet, target] = id.split(':');
    if (kind !== TICK_PREFIX || !scope.characterIds.has(Number(pilot))) return true;
    const key = colonyKey(Number(pilot), Number(planet));
    if (notReadKeys.has(key)) return true;
    const products = makes.get(key);
    return products !== undefined && !products.has(Number(target));
  });
}

function removals(
  pin: PiPinKind,
  count: number,
  setup: ColonySetup,
  wanted: ReadonlyMap<number, number>,
  pi: PiData
): number[] {
  const lines =
    pin === 'extractorControlUnit'
      ? setup.extractors
      : setup.factories.filter((line) => pi.schematics[String(line.typeId)].facility === pin);
  const surplus = lines
    .map((line) => ({
      typeId: line.typeId,
      spare: Math.max(0, line.count - (wanted.get(line.typeId) ?? 0)),
    }))
    .filter((line) => line.spare > 0)
    .sort((a, b) => b.spare - a.spare || a.typeId - b.typeId);
  const typeIds: number[] = [];
  let left = count;
  for (const line of surplus) {
    if (left <= 0) break;
    typeIds.push(line.typeId);
    left -= line.spare;
  }
  return typeIds;
}

export function rebuildStages(
  pick: ChangePick,
  setup: ColonySetup,
  scope: ColonyScope,
  pi: PiData
): RebuildStage[] {
  const target = pick.pick.typeId;
  const prefix = rebuildTickPrefix(scope, pick.planetId, target);
  const stages: Record<RebuildStageId, RebuildItem[]> = {
    'make-room': [],
    extract: [],
    build: [],
    connect: [],
  };
  const add = (stage: RebuildStageId, key: string, item: Unticked) =>
    stages[stage].push({ id: `${prefix}${stage}:${key}`, ...item });

  const sets = pick.steps.flatMap((step) => (step.verb === 'set' ? [step] : []));
  const wanted = new Map(sets.map((step) => [step.typeId, step.count]));
  const extracting = new Map(setup.extractors.map((line) => [line.typeId, line.count]));
  const making = new Map(setup.factories.map((line) => [line.typeId, line.count]));

  for (const step of pick.steps) {
    if (step.verb === 'upgrade') {
      const { fromLevel, toLevel } = step;
      add('make-room', 'command-center', { kind: 'command-center', fromLevel, toLevel });
    }
    if (step.verb === 'remove') {
      const { pin, count } = step;
      const typeIds = removals(pin, count, setup, wanted, pi);
      add('make-room', `remove-${pin}`, { kind: 'remove', pin, count, typeIds });
    }
    if (step.verb === 'place' && !sets.some((set) => set.pin === step.pin)) {
      add('build', `place-${step.pin}`, { kind: 'place', pin: step.pin, count: step.count });
    }
  }

  const extracts = sets.filter((set) => set.pin === 'extractorControlUnit');
  const total = setup.extractors.reduce((sum, line) => sum + line.count, 0);
  const wantedTotal = extracts.reduce((sum, set) => sum + set.count, 0);
  const kept = extracts.reduce(
    (sum, set) => sum + Math.min(set.count, extracting.get(set.typeId) ?? 0),
    0
  );
  let movable = Math.min(total, wantedTotal) - kept;
  for (const { typeId, count } of extracts) {
    const short = count - Math.min(count, extracting.get(typeId) ?? 0);
    const moved = Math.min(short, movable);
    movable -= moved;
    if (moved > 0) {
      add('extract', `move-${typeId}`, { kind: 'move-extractor', typeId, count: moved });
    }
    if (short > moved) {
      add('extract', `add-${typeId}`, { kind: 'add-extractor', typeId, count: short - moved });
    }
  }

  for (const make of pick.pick.recipe.makes) {
    const { typeId, facility } = make;
    const count = (wanted.get(typeId) ?? 1) - (making.get(typeId) ?? 0);
    if (count > 0) add('build', `make-${typeId}`, { kind: 'factory', typeId, facility, count });
    const typeIds = pi.schematics[String(typeId)].inputs.map((input) => input.typeID);
    add('connect', `to-${typeId}`, { kind: 'route', typeIds, toTypeId: typeId });
  }
  add('connect', 'to-launchpad', { kind: 'route', typeIds: [target], toTypeId: null });

  return (Object.keys(stages) as RebuildStageId[])
    .map((stage) => ({ stage, items: stages[stage] }))
    .filter((each) => each.items.length > 0);
}
