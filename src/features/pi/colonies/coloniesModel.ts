import type { CharacterPlanet, CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { forecastColony, forecastHoursToFull, type ColonyForecast } from '@/engine/pi/forecast';
import { parseInstant } from '@/engine/esiInstant';
import { colonyAttention } from '@/engine/pi/colonyStatus';
import type { QuickWin } from '@/engine/pi/planAdvice';
import type { ColonyStatus } from '@/engine/pi/types';
import {
  extractorExpiryMs,
  extractorInstallMs,
  colonyStatusFromPins,
  colonyStorageFill,
  hasUnverifiedExtractors,
  pinRole,
} from '@/engine/pi/colonyPins';
import { allExtractionStopped, builtAdvice } from '../systemPlanetModel';
import { colonyPlan } from '../colonyPlan';
import { workingPins } from '../feedableColony';
import { colonyStorage } from '../colonyThroughput';
import { fillsBeforeHaul } from '../colonyFillModel';
import { HOUR_MS } from '@/lib/age';

export const DAY_HOURS = 24;
export const STALE_AFTER_HOURS = 24;

export type CheckStatus = 'stopped' | 'expiring' | 'needs-look' | 'unknown' | 'healthy';

export const STATUS_RANK: Record<CheckStatus, number> = {
  stopped: 0,
  expiring: 1,
  'needs-look': 2,
  unknown: 3,
  healthy: 4,
};

export interface StatusFacts {
  verified: boolean;
  status: ColonyStatus;
  nowMs: number;
  windowMs: number;
  hoursToFull: number | null;
  haulHours: number;
  idleFactories: number;
}

export function checkStatus(facts: StatusFacts): CheckStatus {
  if (!facts.verified) return 'unknown';
  const attention = colonyAttention(facts.status, facts.nowMs, facts.windowMs);
  if (attention === 'idle') return 'stopped';
  if (attention === 'expiring-soon') return 'expiring';
  if (
    attention === 'decayed' ||
    fillsBeforeHaul(facts.hoursToFull, facts.haulHours) ||
    facts.idleFactories > 0
  ) {
    return 'needs-look';
  }
  return 'healthy';
}

export type FaultTag =
  | { kind: 'idle-factories'; count: number; expected: boolean }
  | { kind: 'room-extractors'; count: number; gainPerDay: number | null }
  | { kind: 'room-factories'; productTypeId: number; count: number; gainPerDay: number | null }
  | { kind: 'stale'; hours: number };

export type IdleMark = 'markable' | 'expected' | 'stale' | null;

export interface IdleMarkFacts {
  status: CheckStatus;
  decayed: boolean;
  fillsBeforeHaul: boolean;
  tags: readonly FaultTag[];
  idleFactories: number;
  idleKnown: boolean;
  expectedIdle: number | null;
}

export function idleMark(facts: IdleMarkFacts): IdleMark {
  const { expectedIdle, idleFactories } = facts;
  if (expectedIdle !== null && facts.idleKnown && expectedIdle !== idleFactories) return 'stale';
  const idleOnly =
    facts.status === 'needs-look' &&
    !facts.decayed &&
    !facts.fillsBeforeHaul &&
    idleFactories > 0 &&
    facts.tags.every((tag) => tag.kind === 'idle-factories');
  if (!idleOnly) return null;
  return expectedIdle === idleFactories ? 'expected' : 'markable';
}

export interface ExtractorFacts {
  expiryMs: number | null;
  remainingFraction: number | null;
  due: number;
  total: number;
}

export interface StorageFacts {
  hoursToFull: number | null;
  extractionStopped: boolean;
  haulHours: number;
  fillsBeforeHaul: boolean;
  stallHours: number;
  capacityM3: number | null;
  usedM3: number | null;
  forecast: ColonyForecast | null;
}

export interface LoadFacts {
  cpu: number | null;
  power: number | null;
  ccLevel: number;
  cpuUsed: number | null;
  cpuBudget: number | null;
  powerUsed: number | null;
  powerBudget: number | null;
  linkLoadUnknown: boolean;
}

export interface ColonyCheckRow {
  key: string;
  characterId: number;
  planetId: number;
  systemId: number;
  planetType: CharacterPlanet['planet_type'];
  radiusKm: number | null;
  status: CheckStatus;
  extractor: ExtractorFacts;
  storage: StorageFacts;
  load: LoadFacts;
  idleFactories: number;
  idleMark: IdleMark;
  tags: FaultTag[];
  quickWins: readonly QuickWin[];
  todayPerDay: number | null;
  dataAgeHours: number | null;
}

export interface ColonyEntry {
  row: ColonyCheckRow;
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail | null;
  fetchedAtMs: number | null;
  adviceReady: boolean;
}

export interface RowAdvice {
  quickWins: readonly QuickWin[];
  todayPerDay: number | null;
}

export function rowAdvice(
  advice: RowAdvice | null | undefined,
  pricesFailed: boolean
): RowAdvice | null {
  if (!advice) return null;
  return pricesFailed ? { quickWins: advice.quickWins, todayPerDay: null } : advice;
}

export interface RowInput {
  characterId: number;
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail | null;
  pi: PiData | null;
  radiusKm: number | null;
  nowMs: number;
  windowMs: number;
  haulHours: number;
  advice: RowAdvice | null;
  dataAgeHours?: number | null;
  detailFetchedAt?: Date;
  expectedIdle?: number | null;
}

function extractorFacts(
  pins: readonly PlanetPin[],
  nowMs: number
): { facts: ExtractorFacts; soonest: PlanetPin | null } {
  const extractors = pins
    .filter((pin) => pinRole(pin) === 'extractor')
    .map((pin) => ({ pin, expiryMs: extractorExpiryMs(pin) }))
    .filter((entry): entry is { pin: PlanetPin; expiryMs: number } => entry.expiryMs !== null);
  if (extractors.length === 0) {
    return {
      facts: {
        expiryMs: null,
        remainingFraction: null,
        due: 0,
        total: pins.filter((pin) => pinRole(pin) === 'extractor').length,
      },
      soonest: null,
    };
  }
  const soonest = extractors.reduce((best, entry) =>
    entry.expiryMs < best.expiryMs ? entry : best
  );
  const installMs = extractorInstallMs(soonest.pin);
  const span = installMs === null ? 0 : soonest.expiryMs - installMs;
  return {
    facts: {
      expiryMs: soonest.expiryMs,
      remainingFraction:
        span > 0 ? Math.min(1, Math.max(0, (soonest.expiryMs - nowMs) / span)) : null,
      due: extractors.filter((entry) => entry.expiryMs <= soonest.expiryMs + DAY_HOURS * HOUR_MS)
        .length,
      total: extractors.length,
    },
    soonest: soonest.pin,
  };
}

const fraction = (used: number, budget: number): number | null =>
  budget > 0 ? used / budget : null;

export function colonyCheckRow(input: RowInput): ColonyCheckRow {
  const { planet, detail, pi, nowMs, windowMs, haulHours } = input;
  const pins = detail?.pins ?? [];
  const status = colonyStatusFromPins(pins, nowMs);
  const verified = detail !== null && !hasUnverifiedExtractors(pins);

  const built = detail && pi ? builtAdvice(planet, detail, pi, input.radiusKm, nowMs) : null;
  const storage = built && pi ? colonyStorage(built, pins, pi, haulHours) : null;
  const idle = built && pi ? colonyPlan(built, pi).idle : null;
  const starvedFactories = built && pi ? pins.length - workingPins(pins, pi).length : 0;
  const idleFactories =
    starvedFactories +
    (idle ? idle.lines.reduce((sum, entry) => sum + entry.line.surplusPins, 0) : 0);
  const forecast =
    detail && pi
      ? forecastColony({
          pins,
          routes: detail.routes,
          pi,
          snapshotMs: parseInstant(planet.last_update),
          detailFetchedMs: input.detailFetchedAt?.getTime(),
          nowMs,
        })
      : null;
  const hoursToFull = forecast
    ? forecastHoursToFull(forecast, nowMs)
    : (storage?.hoursToFull ?? null);
  const fill = pi ? colonyStorageFill(pins, pi) : null;

  const { facts: extractor } = extractorFacts(pins, nowMs);
  const rawStatus = checkStatus({
    verified,
    status,
    nowMs,
    windowMs,
    hoursToFull,
    haulHours,
    idleFactories,
  });
  const quickWins = input.advice?.quickWins ?? [];
  const todayPerDay = input.advice?.todayPerDay ?? null;

  const tags: FaultTag[] = [];
  if (idleFactories > 0) {
    tags.push({ kind: 'idle-factories', count: idleFactories, expected: false });
  }
  for (const win of quickWins) {
    if (win.detail.kind !== 'spare-room') continue;
    tags.push(
      win.detail.what === 'extractors'
        ? { kind: 'room-extractors', count: win.detail.extraEcus, gainPerDay: win.gainPerDay }
        : {
            kind: 'room-factories',
            productTypeId: win.detail.productTypeId,
            count: win.detail.factories,
            gainPerDay: win.gainPerDay,
          }
    );
  }
  const dataAgeHours = input.dataAgeHours ?? null;
  if (dataAgeHours !== null && dataAgeHours >= STALE_AFTER_HOURS) {
    tags.push({ kind: 'stale', hours: dataAgeHours });
  }
  const fills = fillsBeforeHaul(hoursToFull, haulHours);
  const mark = idleMark({
    status: rawStatus,
    decayed: status.decayed === true,
    fillsBeforeHaul: fills,
    tags,
    idleFactories,
    idleKnown: built !== null && pi !== null,
    expectedIdle: input.expectedIdle ?? null,
  });
  const expected = mark === 'expected';
  const rowStatus = expected ? 'healthy' : rawStatus;
  const rowTags = expected
    ? tags.map((tag) => (tag.kind === 'idle-factories' ? { ...tag, expected } : tag))
    : tags;
  const rowWins = expected
    ? quickWins.filter((win) => win.detail.kind !== 'idle-factories')
    : quickWins;

  return {
    key: `${input.characterId}:${planet.planet_id}`,
    characterId: input.characterId,
    planetId: planet.planet_id,
    systemId: planet.solar_system_id,
    planetType: planet.planet_type,
    radiusKm: input.radiusKm,
    status: rowStatus,
    extractor,
    storage: {
      hoursToFull,
      extractionStopped: built !== null && allExtractionStopped(built),
      haulHours,
      fillsBeforeHaul: fills,
      stallHours: fills && hoursToFull !== null ? haulHours - Math.max(0, hoursToFull) : 0,
      capacityM3: fill?.capacityM3 ?? null,
      usedM3: fill?.usedM3 ?? null,
      forecast,
    },
    load: {
      cpu: built ? fraction(built.pinLoad.load.cpu, built.budget.cpu) : null,
      power: built ? fraction(built.pinLoad.load.powergrid, built.budget.powergrid) : null,
      ccLevel: planet.upgrade_level,
      cpuUsed: built?.pinLoad.load.cpu ?? null,
      cpuBudget: built?.budget.cpu ?? null,
      powerUsed: built?.pinLoad.load.powergrid ?? null,
      powerBudget: built?.budget.powergrid ?? null,
      linkLoadUnknown:
        built !== null && built.pinLoad.linkCount > 0 && built.pinLoad.linkLoad === null,
    },
    idleFactories,
    idleMark: mark,
    tags: rowTags,
    quickWins: rowWins,
    todayPerDay,
    dataAgeHours,
  };
}

export function compareRows(a: ColonyCheckRow, b: ColonyCheckRow): number {
  return (
    STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    (a.extractor.expiryMs ?? Infinity) - (b.extractor.expiryMs ?? Infinity) ||
    (a.storage.hoursToFull ?? Infinity) - (b.storage.hoursToFull ?? Infinity) ||
    a.planetId - b.planetId
  );
}

export function sortRows(rows: readonly ColonyCheckRow[]): ColonyCheckRow[] {
  return [...rows].sort(compareRows);
}

export { HOUR_MS } from '@/lib/age';
