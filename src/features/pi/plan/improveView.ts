import type { CharacterPlanet } from '@/esi/endpoints';
import type { AccountMove, AccountPlan } from '@/engine/pi/accountPlan';
import type { PlanetType } from '@/engine/pi/goalTypes';
import type { RebuildOption, RebuildPreference } from '@/engine/pi/planAdvice';
import type { ThinSales } from '@/engine/pi/salesCap';
import type { PinLoad } from '@/engine/pi/types';
import type { PiData } from '@/sde/types';
import { accountView } from '../accountPlanModel';
import { planColonyAnchor } from '../piPlanLink';
import type { PlanAdvice, PlanColonyAdvice } from '../planAdviceModel';
import { DAYS_PER_WEEK } from '../findBestHowTo';
import { loadPercent } from '../planView';
import type { ColonyScope } from '../colonyOwners';
import { rebuildStages, type ChangePick, type RebuildStage } from './rebuildChecklist';

export interface LoadView {
  level: number;
  cpuPercent: number;
  powerPercent: number;
}

export interface AlternativeToday {
  typeId: number;
  gainPerDay: number;
  savesM3PerWeek: number | null;
  sameBuildings: boolean;
}

export interface ImproveChange {
  planetId: number;
  name: string | null;
  planetType: PlanetType;
  anchor: string;
  fromTypeIds: readonly number[];
  toTypeId: number;
  gainPerDay: number;
  savesM3PerWeek: number | null;
  minutes: number;
  extractorsToday: number;
  stages: RebuildStage[];
  tickIds: string[];
  loadAfter: LoadView | null;
  alternative: AlternativeToday | null;
}

export type KeptReason =
  | 'already-best'
  | 'gain-too-small'
  | 'no-candidates'
  | 'no-haul-saving'
  | 'no-detail'
  | 'link-cost'
  | 'no-measured-extraction'
  | 'unpriced'
  | 'unknown';

export interface KeptColony {
  planetId: number;
  anchor: string;
  name: string | null;
  planetType: PlanetType | null;
  typeIds: readonly number[];
  measured: boolean;
  reason: KeptReason;
}

export interface MixChange {
  typeId: number;
  hostId: number;
  planetIds: number[];
  gainPerDay: number;
  hauls: AccountMove[];
  buys: AccountMove[];
  m3PerWeek: number;
  insteadOf: { planetId: number; typeIds: readonly number[] }[];
  skipsQuickWinsOf: number[];
  thin: (ThinSales & { counted: true }) | null;
}

export interface MixView {
  morePerDay: number;
  totalPerDay: number;
  unknownCount: number;
  changes: MixChange[];
}

export interface ImproveView {
  empty: boolean;
  preference: RebuildPreference;
  headline: {
    changeCount: number;
    todayPerDay: number | null;
    afterPerDay: number | null;
    todayM3PerWeek: number | null;
    afterM3PerWeek: number | null;
    unknownColonies: number;
  };
  changes: ImproveChange[];
  kept: KeptColony[];
  hauling: {
    m3PerWeek: number | null;
    m3PerTrip: number | null;
    tripsPerWeek: number;
    haulDays: number;
    complete: boolean;
    route: PlanAdvice['haul']['route'];
    fit: PlanAdvice['haul']['fit'];
  };
  quickWins: { count: number; gainPerDay: number; unpriced: number };
}

export interface ImproveInput {
  advice: PlanAdvice;
  pi: PiData;
  scope: ColonyScope;
  colonies: readonly Pick<CharacterPlanet, 'planet_id' | 'planet_type'>[];
}

function loadView(level: number, used: PinLoad, budget: PinLoad): LoadView | null {
  if (budget.cpu <= 0 || budget.powergrid <= 0) return null;
  return {
    level,
    cpuPercent: loadPercent(used.cpu, budget.cpu),
    powerPercent: loadPercent(used.powergrid, budget.powergrid),
  };
}

function savedPerWeek(todayM3PerDay: number | null, option: RebuildOption): number | null {
  return todayM3PerDay === null ? null : (todayM3PerDay - option.m3PerDay) * DAYS_PER_WEEK;
}

function samePins(a: RebuildOption, b: RebuildOption): boolean {
  const kinds = new Set([...Object.keys(a.pins), ...Object.keys(b.pins)]) as Set<
    keyof typeof a.pins
  >;
  return (
    a.needsCcLevel === b.needsCcLevel &&
    [...kinds].every((kind) => (a.pins[kind] ?? 0) === (b.pins[kind] ?? 0))
  );
}

function alternativeOf(
  rebuild: ChangePick,
  todayM3PerDay: number | null,
  preference: RebuildPreference
): AlternativeToday | null {
  const { alternative, pick } = rebuild;
  if (!alternative) return null;
  const savesM3PerWeek = savedPerWeek(todayM3PerDay, alternative);
  const worthIt = preference === 'isk' ? alternative.gainPerDay > 0 : (savesM3PerWeek ?? 0) > 0;
  if (!worthIt) return null;
  return {
    typeId: alternative.typeId,
    gainPerDay: alternative.gainPerDay,
    savesM3PerWeek,
    sameBuildings: samePins(pick, alternative),
  };
}

function changeOf(
  colony: PlanColonyAdvice,
  rebuild: ChangePick,
  input: ImproveInput
): ImproveChange {
  const { setup, rebuildFit } = colony;
  const stages = rebuildStages(rebuild, setup, input.scope, input.pi);
  return {
    planetId: colony.planetId,
    name: colony.name,
    planetType: colony.planetType,
    anchor: colony.anchor,
    fromTypeIds: colony.sells,
    toTypeId: rebuild.pick.typeId,
    gainPerDay: rebuild.gainPerDay,
    savesM3PerWeek: savedPerWeek(colony.todayM3PerDay, rebuild.pick),
    minutes: rebuild.minutes,
    extractorsToday: setup.extractors.reduce((sum, line) => sum + line.count, 0),
    stages,
    tickIds: stages.flatMap((stage) => stage.items.map((item) => item.id)),
    loadAfter: rebuildFit ? loadView(rebuildFit.level, rebuildFit.used, rebuildFit.budget) : null,
    alternative: alternativeOf(rebuild, colony.todayM3PerDay, input.advice.preference),
  };
}

function refusalOf(colony: PlanColonyAdvice, reason: string): KeptReason {
  if (reason === 'needs-link-cost') return 'link-cost';
  if (reason === 'needs-measured-extraction') return 'no-measured-extraction';
  const { unknownReason } = colony;
  return unknownReason === 'unpriced' || unknownReason === 'no-measured-extraction'
    ? unknownReason
    : 'unknown';
}

function keptOf(input: ImproveInput): KeptColony[] {
  const { advice, colonies } = input;
  const typeOf = new Map(colonies.map((colony) => [colony.planet_id, colony.planet_type]));
  const kept = advice.colonies.flatMap((colony): KeptColony[] => {
    const { rebuild } = colony;
    if (rebuild.status === 'change') return [];
    return [
      {
        planetId: colony.planetId,
        anchor: colony.anchor,
        name: colony.name,
        planetType: colony.planetType,
        typeIds: colony.sells,
        measured: rebuild.status === 'keep',
        reason: rebuild.status === 'keep' ? rebuild.reason : refusalOf(colony, rebuild.reason),
      },
    ];
  });
  return [
    ...kept,
    ...advice.excluded.map((colony): KeptColony => ({
      planetId: colony.planetId,
      anchor: planColonyAnchor(colony.name, colony.planetId),
      name: colony.name,
      planetType: typeOf.get(colony.planetId) ?? null,
      typeIds: [],
      measured: false,
      reason: colony.reason,
    })),
  ];
}

export function buildMixView(advice: PlanAdvice, plan: AccountPlan | null): MixView | null {
  if (plan === null || advice.preference !== 'isk') return null;
  const { changes, totalPerDay, apartTotalPerDay, unknownCount } = accountView(plan);
  const morePerDay = totalPerDay - apartTotalPerDay;
  if (changes.length === 0 || !(morePerDay > 0)) return null;
  const colonyOf = new Map(advice.colonies.map((colony) => [colony.planetId, colony]));
  const own = (planetId: number) => colonyOf.get(planetId)?.afterRebuildPerDay ?? 0;
  const replacedOn = (planetId: number) => {
    const colony = colonyOf.get(planetId);
    if (!colony) return [];
    return colony.rebuild.status === 'change' ? [colony.rebuild.pick.typeId] : colony.sells;
  };
  return {
    morePerDay,
    totalPerDay,
    unknownCount,
    changes: changes
      .map((group): MixChange => ({
        typeId: group.typeId,
        hostId: group.hostId ?? group.planetIds[0],
        planetIds: group.planetIds,
        gainPerDay: group.iskPerDay - group.planetIds.reduce((sum, id) => sum + own(id), 0),
        hauls: group.moves.filter((move) => move.from !== 'hub'),
        buys: group.moves.filter((move) => move.from === 'hub'),
        m3PerWeek: group.m3PerWeek,
        insteadOf: group.planetIds.map((planetId) => ({
          planetId,
          typeIds: replacedOn(planetId),
        })),
        skipsQuickWinsOf: group.planetIds.filter(
          (planetId) => (colonyOf.get(planetId)?.quickWins.length ?? 0) > 0
        ),
        thin: group.thin && { ...group.thin, counted: true },
      }))
      .sort((a, b) => b.gainPerDay - a.gainPerDay || a.typeId - b.typeId),
  };
}

export function buildImproveView(input: ImproveInput): ImproveView {
  const { advice } = input;
  const { totals, haul, preference } = advice;
  const weekly = (perTrip: number | null) =>
    perTrip === null ? null : perTrip * haul.tripsPerWeek;
  const changes = advice.colonies
    .flatMap((colony) =>
      colony.rebuild.status === 'change' ? [changeOf(colony, colony.rebuild, input)] : []
    )
    .sort(
      (a, b) =>
        (preference === 'haul' ? (b.savesM3PerWeek ?? 0) - (a.savesM3PerWeek ?? 0) : 0) ||
        b.gainPerDay - a.gainPerDay ||
        a.planetId - b.planetId
    );
  return {
    empty: advice.colonies.length === 0,
    preference,
    headline: {
      changeCount: changes.length,
      todayPerDay: totals.todayPerDay,
      afterPerDay: totals.afterRebuildPerDay,
      todayM3PerWeek: weekly(haul.todayM3PerTrip),
      afterM3PerWeek: weekly(haul.m3PerTrip),
      unknownColonies: totals.unknownColonies + advice.excluded.length,
    },
    changes,
    kept: keptOf(input),
    hauling: {
      m3PerWeek: weekly(haul.m3PerTrip),
      m3PerTrip: haul.m3PerTrip,
      tripsPerWeek: haul.tripsPerWeek,
      haulDays: haul.haulDays,
      complete: haul.complete && advice.excluded.length === 0,
      route: haul.route,
      fit: haul.fit,
    },
    quickWins: {
      count: advice.quickWins.length,
      gainPerDay: advice.colonies.reduce((sum, colony) => sum + colony.quickWinGainPerDay, 0),
      unpriced: totals.unpricedQuickWins,
    },
  };
}
