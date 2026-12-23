import { HOUR_MS } from '@/lib/age';
import type { ColoniesView, ColonyRowModel, ColonyStep } from './coloniesView';
import type { SupplyLine, SupplyRun } from './supplyRunModel';

export const SEED_NOW = Date.parse('2026-12-22T22:42:00Z');
export const seedHours = (hours: number) => SEED_NOW + hours * HOUR_MS;

export function colonyRowSeed(overrides: Partial<ColonyRowModel> = {}): ColonyRowModel {
  return {
    key: '1:101',
    characterId: 1,
    planetId: 101,
    systemId: 30000001,
    planetType: 'temperate',
    own: true,
    group: 'running',
    status: 'healthy',
    measured: true,
    productTypeIds: [3645],
    leadProductTypeId: 3645,
    when: { kind: 'restart', atMs: seedHours(40), tone: 'dim' },
    storageFirstAtMs: null,
    todo: [],
    worth: null,
    minutes: 0,
    steps: [],
    forecast: { kind: 'quiet', reason: 'until-stop', stopMs: seedHours(40) },
    facts: {
      extractors: [
        {
          pinId: 1,
          resourceTypeId: 2268,
          heads: 9,
          stopMs: seedHours(40),
          stopped: false,
          soon: false,
        },
      ],
      factories: [{ typeId: 3645, count: 2 }],
      commandCenter: {
        cpu: 0.35,
        power: 0.75,
        ccLevel: 4,
        cpuUsed: 1,
        cpuBudget: 1,
        powerUsed: 1,
        powerBudget: 1,
        linkLoadUnknown: false,
      },
    },
    openedAtMs: seedHours(-1),
    fetchedAtMs: SEED_NOW,
    idleFactories: 0,
    ...overrides,
  };
}

export function restartStepSeed(overrides: Partial<ColonyStep> = {}): ColonyStep {
  return {
    id: 'colony:1:101:restart',
    part: { kind: 'restart', extractors: 1, total: 1, stopped: 1, resourceTypeIds: [2268] },
    boundTo: 'tick',
    done: false,
    optional: false,
    idleMark: null,
    worth: { kind: 'adds', perDay: 1_200_000 },
    ...overrides,
  };
}

export function coloniesViewSeed(
  rows: readonly ColonyRowModel[],
  overrides: Partial<ColoniesView> = {}
): ColoniesView {
  const now = rows.filter((row) => row.group === 'now');
  return {
    groups: (['now', 'worth', 'running'] as const)
      .map((id) => ({ id, rows: rows.filter((row) => row.group === id) }))
      .filter((group) => group.rows.length > 0),
    badgeCount: now.length,
    due: { own: now.length, alts: 0, altCharacters: 0 },
    next: null,
    nextBlockedBy: null,
    minutes: { own: 12, alts: 0 },
    priced: true,
    isk: {
      todayPerDay: 5_700_000,
      withListedPerDay: 7_300_000,
      excludes: { unknownColonies: 0, unpricedSteps: 0, altColonies: 0 },
    },
    supply: null,
    ...overrides,
  };
}

export function supplyLineSeed(overrides: Partial<SupplyLine> = {}): SupplyLine {
  return {
    key: '1:101:2390',
    hostKey: '1:101',
    characterId: 1,
    hostPlanetId: 101,
    sourcePlanetIds: [105],
    typeId: 2390,
    name: 'Electrolytes',
    units: 960,
    m3: 182.4,
    runsOutAtMs: seedHours(18),
    included: true,
    ...overrides,
  };
}

export function supplyRunSeed(overrides: Partial<SupplyRun> = {}): SupplyRun {
  return {
    days: 1,
    hosts: [{ key: '1:101', characterId: 1, planetId: 101, included: true, fetchedAtMs: SEED_NOW }],
    rows: [supplyLineSeed()],
    missing: [],
    copyBlocked: null,
    totals: [],
    multibuy: [{ name: 'Electrolytes', quantity: 960 }],
    units: 960,
    m3: 182.4,
    volumeIncomplete: false,
    planned: [],
    ...overrides,
  };
}
