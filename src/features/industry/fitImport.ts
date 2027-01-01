import type { BuildPlanRecord } from '@/db';
import type { CharacterBlueprint } from '@/esi/endpoints';
import {
  fitToBuildPlans,
  type FitBlueprintLookup,
  type FitBlueprintResolution,
  type FitBuildCandidate,
  type FitSkippedItem,
  type FitToBuildPlansResult,
} from '@/engine/import/fitToBuildPlans';
import { looksLikeEftFit, parseEftFit, type EftFit } from '@/engine/import/eftFit';
import {
  parseAppraisalPasteDetailed,
  type AppraisalUnreadableLine,
} from '@/engine/market/appraisalPaste';
import { pastedCopyRuns } from '@/engine/market/appraisalBlueprints';
import type { ActivityFacilityDefaults } from './facilityDefaults';
import { findOwnedBlueprint, heldCopies } from './data';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import { newBuildPlan } from './newBuildPlan';
import { addBuildGroup, type BuildGroupsValue } from './buildGroups';
import { createBuildPlans } from './buildPlanStore';

const nameIndexes = new WeakMap<BlueprintCatalog, Map<string, number>>();

function nameIndexFor(catalog: BlueprintCatalog): Map<string, number> {
  const cached = nameIndexes.get(catalog);
  if (cached) return cached;
  const index = new Map<string, number>();
  for (const idStr in catalog.typesById) {
    const key = catalog.typesById[idStr].name.toLowerCase();
    if (!index.has(key)) index.set(key, Number(idStr));
  }
  nameIndexes.set(catalog, index);
  return index;
}

const blueprintIndexes = new WeakMap<BlueprintCatalog, Map<string, BlueprintCatalogEntry>>();

function blueprintIndexFor(catalog: BlueprintCatalog): Map<string, BlueprintCatalogEntry> {
  const cached = blueprintIndexes.get(catalog);
  if (cached) return cached;
  const index = new Map<string, BlueprintCatalogEntry>();
  for (const entry of catalog.entries) {
    const key = entry.blueprint.name.toLowerCase();
    if (!index.has(key)) index.set(key, entry);
  }
  blueprintIndexes.set(catalog, index);
  return index;
}

function resolutionOf(entry: BlueprintCatalogEntry): FitBlueprintResolution | null {
  if (entry.productTypeID === null) return null;
  return {
    blueprintTypeID: entry.blueprintTypeID,
    productTypeID: entry.productTypeID,
    productName: entry.productName,
    unitsPerRun: entry.blueprint.products[0]?.quantity ?? 1,
  };
}

export function fitBlueprintLookup(catalog: BlueprintCatalog): FitBlueprintLookup {
  const index = nameIndexFor(catalog);
  return (itemName) => {
    const typeID = index.get(itemName.trim().toLowerCase());
    if (typeID === undefined) return null;
    const entry = catalog.byProductTypeID.get(typeID);
    return entry ? resolutionOf(entry) : null;
  };
}

function listLookup(catalog: BlueprintCatalog): FitBlueprintLookup {
  const byProduct = fitBlueprintLookup(catalog);
  const blueprints = blueprintIndexFor(catalog);
  return (itemName) => {
    const blueprint = blueprints.get(itemName.trim().toLowerCase());
    return blueprint ? resolutionOf(blueprint) : byProduct(itemName);
  };
}

export type FitImportUnreadableLine = Pick<AppraisalUnreadableLine, 'name' | 'lines'>;

export interface FitImportPreview extends FitToBuildPlansResult {
  unreadable: FitImportUnreadableLine[];
  linesByName: ReadonlyMap<string, number[]>;
  pastedCopies: ReadonlyMap<number, number>;
}

function linesByName(rows: readonly { name: string; lines: number[] }[]): Map<string, number[]> {
  const byName = new Map<string, number[]>();
  for (const { name, lines } of rows) {
    const key = name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), ...lines]);
  }
  return byName;
}

function pastedCopiesOf(
  entries: readonly { name: string; quantity: number }[],
  catalog: BlueprintCatalog
): Map<number, number> {
  const blueprints = blueprintIndexFor(catalog);
  const lookup = fitBlueprintLookup(catalog);
  const copies = new Map<number, number>();
  const asUnits = new Set<number>();
  for (const { name, quantity } of entries) {
    const blueprint = blueprints.get(name.trim().toLowerCase());
    if (blueprint) {
      const id = blueprint.blueprintTypeID;
      copies.set(id, (copies.get(id) ?? 0) + quantity);
      continue;
    }
    const product = lookup(name);
    if (product) asUnits.add(product.blueprintTypeID);
  }
  for (const id of asUnits) copies.delete(id);
  return copies;
}

function listAsFit(
  text: string,
  catalog: BlueprintCatalog,
  ownedBlueprints: readonly CharacterBlueprint[]
): {
  fit: EftFit;
  unreadable: FitImportUnreadableLine[];
  lines: Map<string, number[]>;
  copies: Map<number, number>;
} {
  const blueprints = blueprintIndexFor(catalog);
  const held = heldCopies(ownedBlueprints);
  const unitsOf = (entry: BlueprintCatalogEntry, copies: number): number => {
    const { runs } = pastedCopyRuns(held.get(entry.blueprintTypeID) ?? [], copies);
    return runs * (resolutionOf(entry)?.unitsPerRun ?? 1);
  };
  const { entries, unreadable } = parseAppraisalPasteDetailed(text, { textQuantityAsOne: true });
  return {
    fit: {
      shipName: '',
      fitName: '',
      headerLine: 0,
      items: entries.map((entry) => {
        const blueprint = blueprints.get(entry.name.trim().toLowerCase());
        return {
          name: entry.name,
          quantity: blueprint ? unitsOf(blueprint, entry.quantity) : entry.quantity,
          line: entry.lines[0],
        };
      }),
      mutations: [],
      errors: [],
    },
    unreadable,
    lines: linesByName(entries),
    copies: pastedCopiesOf(entries, catalog),
  };
}

export function previewFitImport(
  text: string,
  catalog: BlueprintCatalog,
  ownedBlueprints: readonly CharacterBlueprint[],
  options: { includeCharges?: boolean } = {}
): FitImportPreview {
  if (looksLikeEftFit(text)) {
    const fit = parseEftFit(text);
    const result = fitToBuildPlans(fit, fitBlueprintLookup(catalog), options);
    const unreadable = fit.errors.map((error) => ({ name: error.text, lines: [error.line] }));
    const hull = fit.shipName ? [{ name: fit.shipName, lines: [fit.headerLine] }] : [];
    const lines = linesByName([
      ...hull,
      ...fit.items.map(({ name, line }) => ({ name, lines: [line] })),
    ]);
    return { ...result, unreadable, linesByName: lines, pastedCopies: new Map() };
  }
  const { fit, unreadable, lines, copies } = listAsFit(text, catalog, ownedBlueprints);
  return {
    ...fitToBuildPlans(fit, listLookup(catalog), { ...options, asList: true }),
    unreadable,
    linesByName: lines,
    pastedCopies: copies,
  };
}

export function splitSkipped(
  skipped: readonly FitSkippedItem[],
  catalog: BlueprintCatalog,
  marketNames: ReadonlyMap<string, unknown> | null
): { unknown: FitSkippedItem[]; noBlueprint: FitSkippedItem[]; unsorted: FitSkippedItem[] } {
  if (!marketNames) return { unknown: [], noBlueprint: [], unsorted: [...skipped] };
  const names = nameIndexFor(catalog);
  const blueprints = blueprintIndexFor(catalog);
  const isKnown = ({ name }: FitSkippedItem) => {
    const key = name.trim().toLowerCase();
    return marketNames.has(key) || names.has(key) || blueprints.has(key);
  };
  return {
    unknown: skipped.filter((item) => !isKnown(item)),
    noBlueprint: skipped.filter(isKnown),
    unsorted: [],
  };
}

export function fitImportGroupName(
  preview: FitToBuildPlansResult,
  labels: { withHull: (fit: string, ship: string) => string; untitled: string }
): string {
  const ship = preview.hull?.productName ?? null;
  if (preview.groupName && ship) return labels.withHull(preview.groupName, ship);
  return preview.groupName ?? ship ?? labels.untitled;
}

export interface FitImportPlanContext {
  characterId: number;
  catalog: BlueprintCatalog;
  ownedBlueprints: readonly CharacterBlueprint[];
  defaultsFrom: BuildPlanRecord | null;
  facilityDefaults: ActivityFacilityDefaults;
  assumedMe: number;
  assumedTe: number;
  buildGroupId: string;
}

function entryFor(
  catalog: BlueprintCatalog,
  candidate: FitBuildCandidate
): BlueprintCatalogEntry | null {
  return catalog.byBlueprintTypeID.get(candidate.blueprintTypeID) ?? null;
}

export function fitImportPlans(
  preview: FitToBuildPlansResult,
  context: FitImportPlanContext
): BuildPlanRecord[] {
  const now = Date.now();
  const make = (candidate: FitBuildCandidate, updatedAt: number): BuildPlanRecord | null => {
    const entry = entryFor(context.catalog, candidate);
    if (!entry) return null;
    return newBuildPlan(
      context.characterId,
      entry,
      findOwnedBlueprint(context.ownedBlueprints, candidate.blueprintTypeID),
      context.defaultsFrom,
      context.facilityDefaults,
      {
        runs: candidate.runs,
        assumedMe: context.assumedMe,
        assumedTe: context.assumedTe,
        buildGroupId: context.buildGroupId,
        updatedAt,
      }
    );
  };

  const plans: BuildPlanRecord[] = [];
  const hull = preview.hull ? make(preview.hull, now) : null;
  if (hull) plans.push(hull);
  preview.items.forEach((candidate, index) => {
    const plan = make(candidate, now - 1 - index);
    if (plan) plans.push(plan);
  });
  return plans;
}

export interface FitImportApplyContext extends Omit<FitImportPlanContext, 'buildGroupId'> {
  buildGroups: BuildGroupsValue;
  setBuildGroups: (value: BuildGroupsValue) => Promise<void>;
  groupName: string;
}

export async function applyFitImport(
  preview: FitToBuildPlansResult,
  context: FitImportApplyContext
): Promise<{ groupId: string } | null> {
  const buildGroupId = crypto.randomUUID();
  const newPlans = fitImportPlans(preview, { ...context, buildGroupId });
  if (newPlans.length === 0) return null;
  await context.setBuildGroups(
    addBuildGroup(context.buildGroups, context.characterId, {
      id: buildGroupId,
      name: context.groupName,
    })
  );
  await createBuildPlans(newPlans);
  return { groupId: buildGroupId };
}
