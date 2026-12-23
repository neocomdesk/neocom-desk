import type { PlanetPin } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { isP0 } from '@/engine/pi/chain';
import { factorySchematicId, pinRole } from '@/engine/pi/colonyPins';
import { haulManifest, type HaulLine } from '@/engine/pi/haulManifest';
import { importedInputs, type ImportedInput } from '@/engine/pi/importedInputs';
import { colonyFactoryBalance } from '../factoryBalanceModel';
import { workingPins } from '../feedableColony';
import { builtAdvice } from '../systemPlanetModel';
import type { ColonyCheckRow, ColonyEntry } from './coloniesModel';
import { finalProducts } from './colonyProducts';

const PLENTY_PER_HOUR = 1e12;

export interface SupplyHost {
  key: string;
  characterId: number;
  planetId: number;
  included: boolean;
  fetchedAtMs: number | null;
}

export interface SupplyLine {
  key: string;
  hostKey: string;
  characterId: number;
  hostPlanetId: number;
  sourcePlanetId: number | null;
  typeId: number;
  name: string;
  units: number;
  m3: number | null;
  runsOutAtMs: number | null;
  included: boolean;
}

export interface SupplyRun {
  days: number;
  hosts: SupplyHost[];
  rows: SupplyLine[];
  missing: SupplyHost[];
  copyBlocked: 'missing-detail' | 'nothing' | null;
  totals: HaulLine[];
  multibuy: { name: string; quantity: number }[];
  units: number;
  m3: number;
  volumeIncomplete: boolean;
  oldestFetchedAtMs: number | null;
  planned: { key: string; productTypeId: number; count: number; existing: number }[];
}

interface PlannedFactories {
  productTypeId: number;
  count: number;
  existing: number;
}

function plannedPins(planned: readonly PlannedFactories[], pi: PiData): PlanetPin[] {
  return planned.flatMap(({ productTypeId, count }) => {
    const schematic = pi.schematics[String(productTypeId)];
    if (!schematic) return [];
    return Array.from({ length: count }, (_, index) => ({
      pin_id: -1 - index,
      type_id: 0,
      latitude: 0,
      longitude: 0,
      schematic_id: schematic.schematicId,
    }));
  });
}

function fedPins(entry: ColonyEntry, working: readonly PlanetPin[], pi: PiData): PlanetPin[] {
  const { detail, planet, row } = entry;
  if (!detail) return [];
  const runningMs = row.extractor.expiryMs === null ? 0 : row.extractor.expiryMs - 1;
  const colony = builtAdvice(
    planet,
    { ...detail, pins: [...working] },
    pi,
    row.radiusKm,
    runningMs
  );
  const surplus = new Map(
    colonyFactoryBalance(
      {
        ...colony,
        extractedPerHour: [
          ...colony.extractedPerHour,
          ...importedInputs(working, pi).map(({ typeId }) => ({
            typeId,
            unitsPerHour: PLENTY_PER_HOUR,
          })),
        ],
      },
      pi
    ).flatMap((line) =>
      line.status === 'measured'
        ? [[pi.schematics[String(line.typeId)].schematicId, line.surplusPins] as const]
        : []
    )
  );
  return working.filter((pin) => {
    const schematicId = pinRole(pin) === 'factory' ? factorySchematicId(pin) : undefined;
    const spare = schematicId === undefined ? 0 : (surplus.get(schematicId) ?? 0);
    if (spare <= 0) return true;
    surplus.set(schematicId!, spare - 1);
    return false;
  });
}

export function hauledInputs(
  entry: ColonyEntry,
  planned: readonly PlannedFactories[],
  pi: PiData
): ImportedInput[] {
  const working = workingPins(entry.detail?.pins ?? [], pi);
  const extra = plannedPins(planned, pi);
  const notMadeHere = new Set(importedInputs([...working, ...extra], pi).map((i) => i.typeId));
  return importedInputs([...fedPins(entry, working, pi), ...extra], pi).filter(
    ({ typeId }) => notMadeHere.has(typeId) && !isP0(typeId, pi)
  );
}

export function inputDryAtMs(row: ColonyCheckRow, typeId: number): number | null {
  const times = (row.storage.forecast?.factories ?? []).flatMap((group) =>
    group.missingTypeId === typeId && group.dryAtMs !== null ? [group.dryAtMs] : []
  );
  return times.length > 0 ? Math.min(...times) : null;
}

function sourceOf(
  host: ColonyEntry,
  typeId: number,
  colonies: readonly ColonyEntry[],
  pi: PiData
): number | null {
  const others = colonies.filter(
    ({ row }) => row.characterId === host.row.characterId && row.key !== host.row.key
  );
  if (others.some(({ detail }) => detail === null)) return null;
  const makers = others.filter(({ detail }) =>
    finalProducts(detail?.pins ?? [], pi).includes(typeId)
  );
  return makers.length === 1 ? makers[0].row.planetId : null;
}

export function supplyRun(input: {
  colonies: readonly ColonyEntry[];
  pi: PiData;
  days: number;
  excluded: ReadonlySet<string>;
  planned: ReadonlyMap<string, readonly PlannedFactories[]>;
}): SupplyRun | null {
  const { colonies, pi, days, excluded } = input;
  const hostOf = ({ row, fetchedAtMs }: ColonyEntry): SupplyHost => ({
    key: row.key,
    characterId: row.characterId,
    planetId: row.planetId,
    included: !excluded.has(row.key),
    fetchedAtMs,
  });
  const eligible = colonies.flatMap((entry) => {
    if (!entry.detail) return [];
    const inputs = hauledInputs(entry, input.planned.get(entry.row.key) ?? [], pi);
    return inputs.length > 0 ? [{ entry, key: entry.row.key, inputs }] : [];
  });
  if (eligible.length === 0) return null;

  const missing = colonies.filter(({ detail }) => detail === null).map(hostOf);
  const included = eligible.filter(({ key }) => !excluded.has(key));
  const everyHost = haulManifest(eligible, days);
  const manifest = haulManifest(included, days);
  const fetched = included.flatMap(({ entry }) => entry.fetchedAtMs ?? []);
  return {
    days,
    hosts: eligible.map(({ entry }) => hostOf(entry)),
    rows: eligible.flatMap(({ entry, key }) =>
      (everyHost.colonies.get(key) ?? []).map((line) => ({
        ...line,
        key: `${key}:${line.typeId}`,
        hostKey: key,
        characterId: entry.row.characterId,
        hostPlanetId: entry.row.planetId,
        sourcePlanetId: sourceOf(entry, line.typeId, colonies, pi),
        runsOutAtMs: inputDryAtMs(entry.row, line.typeId),
        included: !excluded.has(key),
      }))
    ),
    missing,
    copyBlocked: missing.some((host) => host.included)
      ? 'missing-detail'
      : manifest.lines.length === 0
        ? 'nothing'
        : null,
    totals: manifest.lines,
    multibuy: manifest.lines.map(({ name, units }) => ({ name, quantity: units })),
    units: manifest.units,
    m3: manifest.m3,
    volumeIncomplete: manifest.volumeIncomplete,
    oldestFetchedAtMs: fetched.length > 0 ? Math.min(...fetched) : null,
    planned: eligible.flatMap(({ key }) =>
      (input.planned.get(key) ?? []).map((factories) => ({ key, ...factories }))
    ),
  };
}
