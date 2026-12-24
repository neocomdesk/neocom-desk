import type { PiData } from '@/sde/types';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import type { EcuRate, PlannerColony, PlannerPolicy } from '@/engine/pi/goalTypes';
import type { PinLoad, PiTier } from '@/engine/pi/types';
import { restartCadenceYield } from '@/engine/pi/restartCadence';
import { DEFAULT_EXTRA_EXTRACTOR_YIELD_FACTOR } from '@/engine/pi/stopTier';
import { builtAdvice, localResourcesFor, type BuiltColonyAdvice } from './systemPlanetModel';
import { extractorProgramsFromPins } from '@/engine/pi/colonyPins';
import { withWorkingFactories } from './feedableColony';
import { currentProductTypeIds, meanHeadsPerExtractor } from './stopTierModel';
import { medianNewLinkLoad } from './unbuiltPlanModel';
import type { CustomsRateSource } from './customsRate';
import { type ColonyCustoms, type CustomsOverrides } from './customsOverride';
import { resolveColonyCustoms } from './colonyCustoms';
import type { ColonyOwners } from './colonyOwners';
import { effectiveLocalResources, type RichnessByPlanet } from './effectiveResources';

export const DEFAULT_PLANNER_HEADS = 10;

export interface Crew {
  commandCenterUpgrades: number | null;
  slots: { allowed: number; max: number; assumed: boolean };
}

export interface PlannerSnapshot {
  colonyRates?: CustomsOverrides;
  colonyCustoms?: ColonyCustoms;
  pi: PiData;
  nowMs: number;
  colonies: readonly CharacterPlanet[];
  details: ReadonlyMap<number, CharacterPlanetDetail>;
  planetRadiusKm: ReadonlyMap<number, number>;
  securityBySystem: ReadonlyMap<number, number | null>;
  customsSkill: number | null;
  owners?: ColonyOwners;
  crew?: Crew;
}

export interface PlannerPrefs {
  restartHours: number;
  fallbackRatePerHour: number;
  customsOverrides: CustomsOverrides;
  disabled: ReadonlySet<number>;
  richness?: RichnessByPlanet;
}

export type ExcludedReason = 'no-detail' | 'no-planet-type' | 'no-link-cost';

export interface PlannerColonyRow {
  planetId: number;
  systemId: number;
  upgradeLevel: number;
  planetType: CharacterPlanet['planet_type'];
  enabled: boolean;
  colony: PlannerColony | null;
  excluded: ExcludedReason | null;
  advice: BuiltColonyAdvice | null;
  taxRate: number;
  taxSource: CustomsRateSource;
  taxOverridden: boolean;
  systemOverridden: boolean;
  colonyOverridden: boolean;
  inherited: { taxRate: number; taxAssumed: boolean };
  rateUnknown: boolean;
  taxAssumed: boolean;
  headsAssumed: boolean;
  linkCostBorrowed: boolean;
}

function programRatesByP0(
  detail: CharacterPlanetDetail,
  restartHours: number
): Map<number, number[]> {
  const productByPin = new Map<number, number>();
  for (const pin of detail.pins) {
    const product = pin.extractor_details?.product_type_id;
    if (product !== undefined) productByPin.set(pin.pin_id, product);
  }
  const out = new Map<number, number[]>();
  for (const program of extractorProgramsFromPins(detail.pins)) {
    const product = productByPin.get(program.pinId);
    if (product === undefined) continue;
    const rate = restartCadenceYield({ program, cadences: [restartHours] })[0]?.unitsPerHour;
    if (rate === undefined || !Number.isFinite(rate) || rate <= 0) continue;
    const list = out.get(product) ?? [];
    list.push(rate);
    out.set(product, list);
  }
  return out;
}

function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function plannerColonies(
  snapshot: PlannerSnapshot,
  prefs: PlannerPrefs
): PlannerColonyRow[] {
  const { pi, nowMs } = snapshot;

  const advice = new Map<number, BuiltColonyAdvice>();
  const measured = new Map<number, Map<number, number[]>>();
  for (const planet of snapshot.colonies) {
    const detail = snapshot.details.get(planet.planet_id);
    if (!detail) continue;
    advice.set(
      planet.planet_id,
      builtAdvice(planet, detail, pi, snapshot.planetRadiusKm.get(planet.planet_id) ?? null, nowMs)
    );
    measured.set(planet.planet_id, programRatesByP0(detail, prefs.restartHours));
  }

  const ownMean = mean([...measured.values()].flatMap((byP0) => [...byP0.values()].flat()));
  const withEcus = [...advice.values()].filter(
    (a) => (a.pinLoad.counts.extractorControlUnit ?? 0) > 0
  );
  const pilotHeads =
    withEcus.length > 0 ? Math.round(mean(withEcus.map(meanHeadsPerExtractor))!) : null;
  const borrowedLink = medianNewLinkLoad(
    [...advice.values()].flatMap((a) => (a.pinLoad.newLinkLoad ? [a.pinLoad.newLinkLoad] : []))
  );

  return snapshot.colonies.map((planet): PlannerColonyRow => {
    const planetId = planet.planet_id;
    const systemId = planet.solar_system_id;
    const customs = resolveColonyCustoms({
      planetId,
      systemId,
      security: snapshot.securityBySystem.get(systemId) ?? null,
      skill: (snapshot.owners?.get(planetId) ?? snapshot).customsSkill,
      overrides: prefs.customsOverrides,
      colonyRates: snapshot.colonyRates,
    });
    const { taxRate } = customs;
    const own = advice.get(planetId) ?? null;
    const base = {
      planetId,
      systemId,
      upgradeLevel: planet.upgrade_level,
      planetType: planet.planet_type,
      advice: own,
      ...customs,
    };
    const excluded = (reason: ExcludedReason): PlannerColonyRow => ({
      ...base,
      enabled: false,
      colony: null,
      excluded: reason,
      headsAssumed: false,
      linkCostBorrowed: false,
    });

    if (!own) return excluded('no-detail');
    if (localResourcesFor(planet.planet_type, pi).length === 0) return excluded('no-planet-type');
    const newLinkCost: PinLoad | null = own.pinLoad.newLinkLoad ?? borrowedLink;
    if (!newLinkCost) return excluded('no-link-cost');

    const running = own.extractors.flatMap((e) =>
      e.productTypeId === null ? [] : [e.productTypeId]
    );
    const picked = prefs.richness?.get(planetId);
    const local = effectiveLocalResources(planet.planet_type, pi, picked, running);
    const ownMeasured = measured.get(planetId) ?? new Map<number, number[]>();
    const ratePerEcu = new Map<number, EcuRate>();
    for (const resource of local) {
      const here = mean(ownMeasured.get(resource.typeID) ?? []);
      ratePerEcu.set(
        resource.typeID,
        here !== null
          ? { unitsPerHour: here, source: 'measured' }
          : ownMean !== null
            ? { unitsPerHour: ownMean, source: 'own-mean' }
            : { unitsPerHour: prefs.fallbackRatePerHour, source: 'assumed' }
      );
    }

    const working = withWorkingFactories(own, snapshot.details.get(planetId)?.pins ?? [], pi);
    const hasEcus = (own.pinLoad.counts.extractorControlUnit ?? 0) > 0;
    const headsPerExtractor = hasEcus
      ? meanHeadsPerExtractor(own)
      : (pilotHeads ?? DEFAULT_PLANNER_HEADS);

    const ecusByP0 = new Map<number, number>();
    for (const extractor of own.extractors) {
      if (extractor.productTypeId === null) continue;
      ecusByP0.set(extractor.productTypeId, (ecusByP0.get(extractor.productTypeId) ?? 0) + 1);
    }
    const p0TypeIds = [...ecusByP0.keys()].sort((a, b) => a - b);

    return {
      ...base,
      enabled: !prefs.disabled.has(planetId),
      excluded: null,
      headsAssumed: !hasEcus,
      linkCostBorrowed: own.pinLoad.newLinkLoad === null,
      colony: {
        planetId,
        planetType: planet.planet_type,
        budget: own.budget,
        newLinkCost,
        headsPerExtractor,
        taxRate,
        ratePerEcu,
        current: { p0TypeIds, productTypeIds: currentProductTypeIds(working, pi), ecusByP0 },
      },
    };
  });
}

export function goalPlannerInput(rows: readonly PlannerColonyRow[]): PlannerColony[] {
  return rows.flatMap((row) => (row.enabled && row.colony ? [row.colony] : []));
}

export function plannerPolicy(options: {
  maxP0Types: 1 | 2;
  buyTiers: readonly PiTier[];
}): PlannerPolicy {
  return {
    maxEcusPerColony: 2,
    maxP0TypesPerColony: options.maxP0Types,
    extraEcuFactor: DEFAULT_EXTRA_EXTRACTOR_YIELD_FACTOR,
    buyTiers: options.buyTiers,
  };
}
