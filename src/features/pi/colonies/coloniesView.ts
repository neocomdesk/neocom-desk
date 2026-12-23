import type { CharacterPlanet } from '@/esi/endpoints';
import type { PiData, PiPinKind } from '@/sde/types';
import { extractorExpiryMs, extractorProgramsFromPins, pinRole } from '@/engine/pi/colonyPins';
import { EFFICIENT_WINDOW_FRACTION } from '@/engine/pi/colonyStatus';
import { hasYieldBaseline, pastEfficientWindow } from '@/engine/pi/extraction';
import { FORECAST_MAX_AGE_MS } from '@/engine/pi/forecast';
import { quickWinMinutes, roomClaim, type QuickWin } from '@/engine/pi/planAdvice';
import { parseInstant } from '@/engine/esiInstant';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { plannedFactoryId, type FactoryOffer } from '../plannedFactory';
import {
  compareRows,
  type CheckStatus,
  type ColonyCheckRow,
  type ColonyEntry,
  type LoadFacts,
} from './coloniesModel';
import { finalProducts, leadProduct, runningProducts } from './colonyProducts';
import { hauledInputs, inputDryAtMs, supplyRun, type SupplyRun } from './supplyRunModel';

export type ColonyGroup = 'now' | 'worth' | 'running';
export type Tone = 'danger' | 'warning' | 'dim';
export type AdviceState = 'pending' | 'ready' | 'failed' | 'prices-failed';

export interface ColoniesViewInput {
  characterId: number;
  colonies: readonly ColonyEntry[];
  pi: PiData | null;
  nowMs: number;
  windowMs: number;
  adviceState: AdviceState;
  offers: readonly FactoryOffer[];
  plannedIds: readonly string[];
  tickedIds: readonly string[];
  supplyDays: number;
  supplyExcluded: ReadonlySet<string>;
}

export interface Worth {
  kind: 'adds' | 'keeps';
  perDay: number;
}

export type StepPart =
  | {
      kind: 'restart';
      extractors: number;
      total: number;
      stopped: number;
      resourceTypeIds: number[];
    }
  | { kind: 'storage'; atMs: number; full: boolean }
  | { kind: 'remove-idle'; count: number }
  | { kind: 'add-heads'; heads: number; resourceTypeId: number | null }
  | { kind: 'add-extractors'; count: number; resourceTypeId: number }
  | {
      kind: 'add-factories';
      productTypeId: number;
      count: number;
      existing: number;
      fromPlanetIds: readonly number[];
      needsRemoval: boolean;
      planned: boolean;
    };

export type TodoPart =
  StepPart | { kind: 'idle-swap'; count: number; heads: number; resourceTypeId: number | null };

export interface ColonyStep {
  id: string;
  part: StepPart;
  boundTo: 'tick' | 'planned';
  done: boolean;
  optional: boolean;
  idleMark: 'markable' | 'expected' | null;
  worth: Worth | null;
}

export type WhenKind =
  | 'stopped'
  | 'stops'
  | 'storage-full'
  | 'storage-fills'
  | 'any-time'
  | 'restart'
  | 'no-extractors'
  | 'unmeasured';

export interface RowWhen {
  kind: WhenKind;
  atMs: number | null;
  tone: Tone;
}

export type ForecastLine =
  | {
      kind: 'fill';
      pinId: number;
      typeId: number;
      store: 'launchpad' | 'storage' | 'command-center';
      atMs: number;
      tone: Tone;
    }
  | {
      kind: 'factories';
      schematicId: number;
      typeId: number;
      count: number;
      atMs: number | null;
      missingTypeId: number | null;
      untilStop: boolean;
      tone: Tone;
    };

export type ForecastView =
  | { kind: 'lines'; lines: ForecastLine[] }
  | { kind: 'quiet'; reason: 'until-stop' | 'stopped' | 'no-extractors'; stopMs: number | null }
  | { kind: 'none'; reason: 'no-detail' | 'too-old' | 'out-of-step' | 'unreadable' };

export interface ColonyFacts {
  extractors: {
    count: number;
    resourceTypeIds: number[];
    headsEach: number | null;
    heads: number;
    stopMs: number | null;
    stopped: number;
  } | null;
  factories: { typeId: number; count: number }[];
  commandCenter: LoadFacts;
}

export interface ColonyRowModel {
  key: string;
  characterId: number;
  planetId: number;
  systemId: number;
  planetType: CharacterPlanet['planet_type'];
  own: boolean;
  group: ColonyGroup;
  status: CheckStatus;
  measured: boolean;
  productTypeIds: number[];
  leadProductTypeId: number | null;
  when: RowWhen;
  storageFirstAtMs: number | null;
  todo: TodoPart[];
  worth: Worth | null;
  minutes: number;
  steps: ColonyStep[];
  forecast: ForecastView;
  facts: ColonyFacts;
  openedAtMs: number | null;
  fetchedAtMs: number | null;
  idleFactories: number;
}

export interface NextDue {
  key: string;
  planetId: number;
  kind: 'restart' | 'storage' | 'inputs';
  atMs: number;
}

export interface ColoniesView {
  groups: { id: ColonyGroup; rows: ColonyRowModel[] }[];
  badgeCount: number;
  due: { own: number; alts: number; altCharacters: number };
  next: NextDue | null;
  nextBlockedBy: 'unmeasured' | null;
  minutes: { own: number; alts: number };
  priced: boolean;
  isk: {
    todayPerDay: number | null;
    withListedPerDay: number | null;
    excludes: {
      unknownColonies: number;
      unpricedSteps: number;
      storageSavingsPerDay: number;
      altColonies: number;
    };
  };
  supply: SupplyRun | null;
}

const TICK_PREFIX = 'colony:';
const GROUPS: readonly ColonyGroup[] = ['now', 'worth', 'running'];
const FULL_SOON_MS = DAY_MS;

export function colonyTickId(key: string, step: string): string {
  return `${TICK_PREFIX}${key}:${step}`;
}

function storageAtMs(row: ColonyCheckRow, nowMs: number): number | null {
  const { forecast, hoursToFull } = row.storage;
  if (forecast) return forecast.fills[0]?.atMs ?? null;
  return hoursToFull === null ? null : Math.round(nowMs + hoursToFull * HOUR_MS);
}

function restartPart(
  entry: ColonyEntry,
  nowMs: number,
  windowMs: number
): { part: Extract<StepPart, { kind: 'restart' }>; expiryMs: number } | null {
  const pins = entry.detail?.pins ?? [];
  const programs = new Map(extractorProgramsFromPins(pins).map((p) => [p.pinId, p]));
  const slowedResources = new Set(
    entry.row.quickWins.flatMap(({ detail }) =>
      detail.kind === 'restart' && detail.reason === 'decayed' ? detail.resourceTypeIds : []
    )
  );
  const timed = pins.flatMap((pin) => {
    const expiryMs = pinRole(pin) === 'extractor' ? extractorExpiryMs(pin) : null;
    return expiryMs === null ? [] : [{ pin, expiryMs }];
  });
  const due = timed.filter(({ pin, expiryMs }) => {
    if (expiryMs - nowMs <= windowMs) return true;
    const program = programs.get(pin.pin_id);
    return (
      slowedResources.has(pin.extractor_details?.product_type_id ?? -1) &&
      program !== undefined &&
      hasYieldBaseline(program) &&
      pastEfficientWindow(program, nowMs, EFFICIENT_WINDOW_FRACTION)
    );
  });
  if (due.length === 0) return null;
  return {
    expiryMs: Math.min(...due.map(({ expiryMs }) => expiryMs)),
    part: {
      kind: 'restart',
      extractors: due.length,
      total: pins.filter((pin) => pinRole(pin) === 'extractor').length,
      stopped: due.filter(({ expiryMs }) => expiryMs <= nowMs).length,
      resourceTypeIds: [
        ...new Set(due.flatMap(({ pin }) => pin.extractor_details?.product_type_id ?? [])),
      ],
    },
  };
}

const addsWorth = (perDay: number | null): Worth | null =>
  perDay === null || perDay <= 0 ? null : { kind: 'adds', perDay };
const keepsWorth = (perDay: number | null): Worth | null =>
  perDay === null || perDay <= 0 ? null : { kind: 'keeps', perDay };

function sumGains(wins: readonly QuickWin[]): number | null {
  return wins.reduce<number | null>(
    (sum, win) => (sum === null || win.gainPerDay === null ? null : sum + win.gainPerDay),
    0
  );
}

interface StepsResult {
  steps: ColonyStep[];
  minutes: number;
  unpriced: number;
}

interface StepContext {
  nowMs: number;
  windowMs: number;
  priced: boolean;
  pricesFailed: boolean;
  planned: ReadonlySet<string>;
  ticked: ReadonlySet<string>;
  offers: readonly FactoryOffer[];
  pi: PiData | null;
}

function colonySteps(entry: ColonyEntry, context: StepContext): StepsResult {
  const { row } = entry;
  const { nowMs, priced, planned } = context;
  const steps: ColonyStep[] = [];
  let minutes = 0;
  let unpriced = 0;
  const add = (
    name: string,
    part: StepPart,
    worth: Worth | null,
    extra: Partial<Pick<ColonyStep, 'id' | 'boundTo' | 'optional' | 'idleMark'>> = {}
  ) => {
    const id = extra.id ?? colonyTickId(row.key, name);
    const boundTo = extra.boundTo ?? 'tick';
    steps.push({
      id,
      part,
      boundTo,
      done: (boundTo === 'planned' ? planned : context.ticked).has(id),
      optional: extra.optional ?? false,
      idleMark: extra.idleMark ?? null,
      worth: priced ? worth : null,
    });
  };

  const restart = restartPart(entry, nowMs, context.windowMs);
  if (restart) {
    const wins = row.quickWins.filter((win) => win.detail.kind === 'restart');
    const gain = wins.length > 0 ? sumGains(wins) : null;
    if (wins.length > 0 && gain === null) unpriced += 1;
    add(
      `restart:${restart.expiryMs}`,
      restart.part,
      wins.length > 0
        ? addsWorth(gain)
        : restart.part.stopped === 0
          ? keepsWorth(row.todayPerDay)
          : null
    );
    minutes += quickWinMinutes({
      kind: 'restart',
      reason: 'stopped',
      extractors: restart.part.extractors,
      resourceTypeIds: [],
    });
  }

  const fillMs = storageAtMs(row, nowMs);
  if (row.storage.fillsBeforeHaul && fillMs !== null) {
    const win = row.quickWins.find(({ detail }) => detail.kind === 'storage');
    add(
      `storage:${parseInstant(entry.planet.last_update) ?? 0}`,
      { kind: 'storage', atMs: fillMs, full: fillMs <= nowMs },
      keepsWorth(win?.gainPerDay ?? null)
    );
    minutes += quickWinMinutes({ kind: 'storage', hoursToFull: 0, haulHours: 0 });
  }

  const offerId = (productTypeId: number) =>
    plannedFactoryId(row.characterId, row.planetId, productTypeId);
  const listedProducts = new Set(
    row.quickWins.flatMap(({ detail }) =>
      detail.kind === 'spare-room' && detail.what === 'factories' && detail.source === 'network'
        ? [detail.productTypeId]
        : []
    )
  );
  const extraOffers = context.offers.filter(
    (offer) =>
      !listedProducts.has(offer.productTypeId) &&
      (context.pricesFailed || planned.has(offerId(offer.productTypeId)))
  );
  const competes = (win: QuickWin) => {
    const claim = roomClaim(win.detail);
    return extraOffers.length > 0 && claim !== null && claim !== 'network-factories';
  };

  const listed = row.quickWins.filter(
    (win) => win.detail.kind === 'idle-factories' || !competes(win)
  );
  const needsRemoval =
    listed.some(
      ({ detail }) =>
        detail.kind === 'spare-room' && detail.what === 'factories' && detail.needsRemoval
    ) ||
    (extraOffers.length > 0 && row.idleFactories > 0);

  if (row.idleFactories > 0) {
    const mark = row.idleMark === 'stale' ? null : row.idleMark;
    const swap = listed.find((win) => win.detail.kind === 'idle-factories' && !competes(win));
    const detail = swap?.detail.kind === 'idle-factories' ? swap.detail : null;
    const swapped = detail?.headsToAdd ? detail.pinCount : 0;
    if (swap && detail?.headsToAdd) {
      add('idle-remove', { kind: 'remove-idle', count: detail.pinCount }, null, { idleMark: mark });
      add(
        'idle-heads',
        { kind: 'add-heads', heads: detail.headsToAdd, resourceTypeId: detail.resourceTypeId },
        addsWorth(swap.gainPerDay)
      );
      if (swap.gainPerDay === null) unpriced += 1;
      minutes += swap.minutes;
    }
    const rest = row.idleFactories - swapped;
    if (rest > 0) {
      add('idle', { kind: 'remove-idle', count: rest }, null, {
        optional: !needsRemoval,
        idleMark: swapped > 0 ? null : mark,
      });
      if (needsRemoval) {
        minutes += quickWinMinutes({
          kind: 'idle-factories',
          pinCount: rest,
          freed: { cpu: 0, powergrid: 0 },
          wouldFeed: 0,
          headsToAdd: null,
          resourceTypeId: null,
        });
      }
    }
  }

  const made = context.pi
    ? new Map(runningProducts(entry.detail?.pins ?? [], context.pi).map((p) => [p.typeId, p.count]))
    : new Map<number, number>();
  const addFactories = (
    productTypeId: number,
    count: number,
    fromPlanetIds: readonly number[],
    removal: boolean,
    network: boolean,
    gain: number | null
  ) => {
    const id = network
      ? offerId(productTypeId)
      : colonyTickId(row.key, `factories:${productTypeId}`);
    if (gain === null) unpriced += 1;
    add(
      '',
      {
        kind: 'add-factories',
        productTypeId,
        count,
        existing: made.get(productTypeId) ?? 0,
        fromPlanetIds,
        needsRemoval: removal,
        planned: network && planned.has(id),
      },
      addsWorth(gain),
      { id, boundTo: network ? 'planned' : 'tick' }
    );
  };
  for (const win of listed) {
    const { detail } = win;
    if (detail.kind !== 'spare-room') continue;
    if (detail.what === 'extractors') {
      add(
        'extractors',
        {
          kind: 'add-extractors',
          count: detail.extraEcus,
          resourceTypeId: detail.resourceTypeId,
        },
        addsWorth(win.gainPerDay)
      );
      if (win.gainPerDay === null) unpriced += 1;
    } else {
      addFactories(
        detail.productTypeId,
        detail.factories,
        detail.routedFrom,
        detail.needsRemoval,
        detail.source === 'network',
        win.gainPerDay
      );
    }
    minutes += win.minutes;
  }
  for (const offer of extraOffers) {
    const fromPlanetIds = [
      ...new Set(
        offer.inputs.flatMap(({ fromPlanetId }) =>
          fromPlanetId === null || fromPlanetId === row.planetId ? [] : [fromPlanetId]
        )
      ),
    ];
    addFactories(
      offer.productTypeId,
      offer.factories,
      fromPlanetIds,
      row.idleFactories > 0,
      true,
      offer.gainPerDay
    );
    minutes += quickWinMinutes({
      kind: 'spare-room',
      what: 'factories',
      productTypeId: offer.productTypeId,
      factories: offer.factories,
      source: 'network',
      routedFrom: fromPlanetIds,
      needsRemoval: row.idleFactories > 0,
    });
  }

  return { steps, minutes, unpriced };
}

function todoParts(steps: readonly ColonyStep[]): TodoPart[] {
  const parts = steps.filter((step) => !step.optional).map((step) => step.part);
  const heads = parts.find((part) => part.kind === 'add-heads');
  if (heads?.kind !== 'add-heads') return parts;
  return parts.flatMap((part): TodoPart[] => {
    if (part.kind === 'add-heads') return [];
    if (part.kind !== 'remove-idle' || part !== parts.find((p) => p.kind === 'remove-idle')) {
      return [part];
    }
    return [
      {
        kind: 'idle-swap',
        count: part.count,
        heads: heads.heads,
        resourceTypeId: heads.resourceTypeId,
      },
    ];
  });
}

function rowWorth(steps: readonly ColonyStep[]): Worth | null {
  const total = (kind: Worth['kind']) =>
    steps.reduce((sum, step) => sum + (step.worth?.kind === kind ? step.worth.perDay : 0), 0);
  return addsWorth(total('adds')) ?? keepsWorth(total('keeps'));
}

function groupOf(row: ColonyCheckRow, steps: readonly ColonyStep[]): ColonyGroup {
  const stopped = steps.some(({ part }) => part.kind === 'restart' && part.stopped > 0);
  if (
    stopped ||
    row.status === 'stopped' ||
    row.status === 'expiring' ||
    row.storage.fillsBeforeHaul
  ) {
    return 'now';
  }
  return steps.some((step) => !step.optional) ? 'worth' : 'running';
}

function whenOf(
  row: ColonyCheckRow,
  group: ColonyGroup,
  steps: readonly ColonyStep[],
  nowMs: number
): RowWhen {
  const { expiryMs } = row.extractor;
  const stopped = steps.some(({ part }) => part.kind === 'restart' && part.stopped > 0);
  if (stopped || row.status === 'stopped')
    return { kind: 'stopped', atMs: expiryMs, tone: 'danger' };
  if (row.status === 'expiring') return { kind: 'stops', atMs: expiryMs, tone: 'warning' };
  if (group === 'now') {
    const atMs = storageAtMs(row, nowMs);
    return atMs !== null && atMs <= nowMs
      ? { kind: 'storage-full', atMs, tone: 'danger' }
      : { kind: 'storage-fills', atMs, tone: 'warning' };
  }
  if (row.status === 'unknown') return { kind: 'unmeasured', atMs: null, tone: 'dim' };
  if (group === 'worth') return { kind: 'any-time', atMs: null, tone: 'dim' };
  return expiryMs === null
    ? { kind: 'no-extractors', atMs: null, tone: 'dim' }
    : { kind: 'restart', atMs: expiryMs, tone: 'dim' };
}

function storeKind(typeId: number, pi: PiData | null): 'launchpad' | 'storage' | 'command-center' {
  const kind: PiPinKind | undefined = pi?.infrastructure.pinKindByTypeId[String(typeId)];
  return kind === 'launchpad' || kind === 'storage' ? kind : 'command-center';
}

function forecastView(entry: ColonyEntry, pi: PiData | null, nowMs: number): ForecastView {
  const { forecast } = entry.row.storage;
  if (!forecast) {
    const openedMs = parseInstant(entry.planet.last_update);
    if (!entry.detail) return { kind: 'none', reason: 'no-detail' };
    if (openedMs !== null && nowMs - openedMs > FORECAST_MAX_AGE_MS) {
      return { kind: 'none', reason: 'too-old' };
    }
    if (openedMs !== null && entry.fetchedAtMs !== null && entry.fetchedAtMs < openedMs) {
      return { kind: 'none', reason: 'out-of-step' };
    }
    return { kind: 'none', reason: 'unreadable' };
  }
  const { fills, factories, hasExtractors, horizonMs } = forecast;
  if (fills.length === 0 && factories.every((group) => group.dryAtMs === null)) {
    if (!hasExtractors) {
      return { kind: 'quiet', reason: 'no-extractors', stopMs: null };
    }
    return {
      kind: 'quiet',
      reason: horizonMs > nowMs ? 'until-stop' : 'stopped',
      stopMs: horizonMs,
    };
  }
  return {
    kind: 'lines',
    lines: [
      ...fills.map(({ pinId, typeId, atMs }): ForecastLine => ({
        kind: 'fill',
        pinId,
        typeId,
        store: storeKind(typeId, pi),
        atMs,
        tone: atMs - nowMs < FULL_SOON_MS ? 'danger' : 'warning',
      })),
      ...factories.map((group): ForecastLine => ({
        kind: 'factories',
        schematicId: group.schematicId,
        typeId: group.outputTypeId,
        count: group.count,
        atMs: group.dryAtMs,
        missingTypeId: group.missingTypeId,
        untilStop: hasExtractors,
        tone: group.dryAtMs === null ? 'dim' : group.dryAtMs <= nowMs ? 'danger' : 'warning',
      })),
    ],
  };
}

function factsOf(entry: ColonyEntry, pi: PiData | null, nowMs: number): ColonyFacts {
  const pins = entry.detail?.pins ?? [];
  const extractors = pins.filter((pin) => pinRole(pin) === 'extractor');
  const heads = extractors.map((pin) => pin.extractor_details?.heads.length ?? 0);
  const expiries = extractors.flatMap((pin) => extractorExpiryMs(pin) ?? []);
  return {
    extractors:
      extractors.length === 0
        ? null
        : {
            count: extractors.length,
            resourceTypeIds: [
              ...new Set(extractors.flatMap((pin) => pin.extractor_details?.product_type_id ?? [])),
            ],
            headsEach: new Set(heads).size === 1 ? heads[0] : null,
            heads: heads.reduce((sum, count) => sum + count, 0),
            stopMs: expiries.length > 0 ? Math.min(...expiries) : null,
            stopped: expiries.filter((expiryMs) => expiryMs <= nowMs).length,
          },
    factories: pi ? runningProducts(pins, pi) : [],
    commandCenter: entry.row.load,
  };
}

function dueTimes(entry: ColonyEntry, pi: PiData | null, nowMs: number): NextDue[] {
  const { row } = entry;
  const base = { key: row.key, planetId: row.planetId };
  const imported = pi ? hauledInputs(entry, [], pi) : [];
  const times: { kind: NextDue['kind']; atMs: number | null }[] = [
    { kind: 'restart', atMs: row.extractor.expiryMs },
    { kind: 'storage', atMs: storageAtMs(row, nowMs) },
    ...imported.map(({ typeId }) => ({ kind: 'inputs' as const, atMs: inputDryAtMs(row, typeId) })),
  ];
  return times.flatMap(({ kind, atMs }) =>
    atMs !== null && atMs > nowMs ? [{ ...base, kind, atMs }] : []
  );
}

interface BuiltRow {
  model: ColonyRowModel;
  row: ColonyCheckRow;
  unpriced: number;
}

function compareIn(group: ColonyGroup) {
  return (a: BuiltRow, b: BuiltRow) => {
    if (group === 'now') return compareRows(a.row, b.row);
    if (group === 'worth') {
      return (
        (b.model.worth?.perDay ?? 0) - (a.model.worth?.perDay ?? 0) || compareRows(a.row, b.row)
      );
    }
    return (
      Number(!a.model.measured) - Number(!b.model.measured) ||
      (a.model.when.atMs ?? Infinity) - (b.model.when.atMs ?? Infinity) ||
      a.model.planetId - b.model.planetId
    );
  };
}

export function buildColoniesView(input: ColoniesViewInput): ColoniesView {
  const { colonies, pi, nowMs, characterId } = input;
  const pricesFailed = input.adviceState === 'prices-failed';
  const priced = input.adviceState === 'ready';
  const planned = new Set(input.plannedIds);
  const ticked = new Set(input.tickedIds);
  const pilots = [...new Set([characterId, ...colonies.map(({ row }) => row.characterId)])];

  const built = colonies.map((entry): BuiltRow => {
    const { row, detail } = entry;
    const own = row.characterId === characterId;
    const result = colonySteps(entry, {
      nowMs,
      windowMs: input.windowMs,
      priced: priced && entry.adviceReady,
      pricesFailed,
      planned,
      ticked,
      offers: own ? input.offers.filter((offer) => offer.planetId === row.planetId) : [],
      pi,
    });
    const { steps } = result;
    const group = groupOf(row, steps);
    const when = whenOf(row, group, steps, nowMs);
    const fillMs = storageAtMs(row, nowMs);
    const productTypeIds = pi && detail ? finalProducts(detail.pins, pi) : [];
    const model: ColonyRowModel = {
      key: row.key,
      characterId: row.characterId,
      planetId: row.planetId,
      systemId: row.systemId,
      planetType: row.planetType,
      own,
      group,
      status: row.status,
      measured: row.status !== 'unknown',
      productTypeIds,
      leadProductTypeId: pi ? leadProduct(productTypeIds, pi) : null,
      when,
      storageFirstAtMs:
        fillMs !== null &&
        when.kind !== 'stopped' &&
        when.kind !== 'storage-full' &&
        when.kind !== 'storage-fills' &&
        row.extractor.expiryMs !== null &&
        fillMs < row.extractor.expiryMs
          ? fillMs
          : null,
      todo: todoParts(steps),
      worth: rowWorth(steps),
      minutes: group === 'running' ? 0 : result.minutes,
      steps,
      forecast: forecastView(entry, pi, nowMs),
      facts: factsOf(entry, pi, nowMs),
      openedAtMs: parseInstant(entry.planet.last_update),
      fetchedAtMs: entry.fetchedAtMs,
      idleFactories: row.idleFactories,
    };
    return { model, row, unpriced: result.unpriced };
  });

  const inGroup = (id: ColonyGroup) =>
    pilots.flatMap((pilot) =>
      built
        .filter(({ model }) => model.group === id && model.characterId === pilot)
        .sort(compareIn(id))
        .map(({ model }) => model)
    );

  const due = built.filter(({ model }) => model.group === 'now').map(({ model }) => model);
  const altsDue = due.filter((model) => !model.own);
  const ownBuilt = built.filter(({ model }) => model.own);
  const known = ownBuilt.filter(({ row }) => row.todayPerDay !== null);
  const today =
    priced && known.length > 0
      ? known.reduce((sum, { row }) => sum + (row.todayPerDay ?? 0), 0)
      : null;
  const worthOf = (rows: readonly BuiltRow[], matches: (step: ColonyStep) => boolean) =>
    rows.reduce(
      (sum, { model }) =>
        sum +
        model.steps.reduce(
          (total, step) => total + (matches(step) ? (step.worth?.perDay ?? 0) : 0),
          0
        ),
      0
    );
  const minutesOf = (own: boolean) =>
    built.reduce((sum, { model }) => sum + (model.own === own ? model.minutes : 0), 0);

  const unmeasured = built.some(({ model }) => !model.measured);
  const upcoming = colonies
    .flatMap((entry) => dueTimes(entry, pi, nowMs))
    .sort((a, b) => a.atMs - b.atMs || a.planetId - b.planetId);

  const plannedByHost = new Map(
    built.map(({ model }) => [
      model.key,
      model.steps.flatMap(({ part, boundTo }) =>
        boundTo === 'planned' && part.kind === 'add-factories' && part.planned
          ? [{ productTypeId: part.productTypeId, count: part.count, existing: part.existing }]
          : []
      ),
    ])
  );

  return {
    groups: GROUPS.map((id) => ({ id, rows: inGroup(id) })),
    badgeCount: due.length - altsDue.length,
    due: {
      own: due.length - altsDue.length,
      alts: altsDue.length,
      altCharacters: new Set(altsDue.map((model) => model.characterId)).size,
    },
    next: unmeasured ? null : (upcoming[0] ?? null),
    nextBlockedBy: unmeasured ? 'unmeasured' : null,
    minutes: { own: minutesOf(true), alts: minutesOf(false) },
    priced,
    isk: {
      todayPerDay: today,
      withListedPerDay:
        today === null ? null : today + worthOf(known, (step) => step.worth?.kind === 'adds'),
      excludes: {
        unknownColonies: priced ? ownBuilt.length - known.length : 0,
        unpricedSteps: priced ? ownBuilt.reduce((sum, { unpriced }) => sum + unpriced, 0) : 0,
        storageSavingsPerDay: worthOf(known, (step) => step.part.kind === 'storage'),
        altColonies: built.length - ownBuilt.length,
      },
    },
    supply: pi
      ? supplyRun({
          colonies,
          pi,
          days: input.supplyDays,
          excluded: input.supplyExcluded,
          planned: plannedByHost,
        })
      : null,
  };
}

export function pruneColonyTicks(
  ticked: readonly string[],
  view: ColoniesView,
  settledKeys: ReadonlySet<string>
): string[] {
  const live = new Set<string>();
  for (const { rows } of view.groups) {
    for (const { steps } of rows) for (const { id } of steps) live.add(id);
  }
  return ticked.filter((id) => {
    if (!id.startsWith(TICK_PREFIX) || live.has(id)) return true;
    const [, characterId, planetId] = id.split(':');
    return !settledKeys.has(`${characterId}:${planetId}`);
  });
}
