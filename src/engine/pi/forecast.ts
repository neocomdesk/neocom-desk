import type { PlanetPin, PlanetRoute } from '@/esi/endpoints';
import type { PiData, PiSchematic } from '@/sde/types';
import { extractorProgramsFromPins, factorySchematicId, pinRole } from './colonyPins';
import { extractorCycleYields, hasYieldBaseline, programCycleCount } from './extraction';
import { volumeOf } from './haulEffort';
import { DAY_MS, HOUR_MS } from '@/lib/age';

export const FORECAST_MAX_AGE_MS = 14 * DAY_MS;
const COMMAND_CENTER_M3 = 500;

export interface ForecastFill {
  pinId: number;
  typeId: number;
  atMs: number;
}

export interface ForecastFactoryGroup {
  schematicId: number;
  outputTypeId: number;
  count: number;
  dryAtMs: number | null;
  missingTypeId: number | null;
}

export interface ColonyForecast {
  snapshotMs: number;
  horizonMs: number;
  hasExtractors: boolean;
  fills: ForecastFill[];
  factories: ForecastFactoryGroup[];
}

interface Store {
  pinId: number;
  typeId: number;
  capacityM3: number;
  usedM3: number;
  units: Map<number, number>;
  fullAtMs: number | null;
}

interface Factory {
  pinId: number;
  schematic: PiSchematic;
  outputTypeId: number;
  buffer: Map<number, number>;
  doneAtMs: number | null;
  ran: boolean;
  dryAtMs: number | null;
  missingTypeId: number | null;
}

interface Delivery {
  atMs: number;
  pinId: number;
  typeId: number;
  units: number;
}

export interface ForecastInput {
  pins: readonly PlanetPin[];
  routes: readonly PlanetRoute[];
  pi: PiData;
  snapshotMs: number | null;
  detailFetchedMs?: number;
  nowMs: number;
}

export function forecastColony(input: ForecastInput): ColonyForecast | null {
  const { pins, routes, pi, snapshotMs, nowMs } = input;
  if (snapshotMs === null || !(nowMs - snapshotMs <= FORECAST_MAX_AGE_MS)) return null;
  if (pins.length === 0) return null;
  if (input.detailFetchedMs !== undefined && input.detailFetchedMs < snapshotMs) return null;

  const pinIds = new Set(pins.map((pin) => pin.pin_id));
  if (routes.some((r) => !pinIds.has(r.source_pin_id) || !pinIds.has(r.destination_pin_id))) {
    return null;
  }

  const volumes = new Map<number, number>();
  const volume = (typeId: number): number => {
    let found = volumes.get(typeId);
    if (found === undefined) {
      found = volumeOf(typeId, pi);
      volumes.set(typeId, found);
    }
    return found;
  };

  const schematics = new Map(
    Object.entries(pi.schematics).map(([typeId, s]) => [
      s.schematicId,
      [Number(typeId), s] as const,
    ])
  );
  const commandCenters = new Set(pi.infrastructure.commandCenterTypeIds);
  const stores = new Map<number, Store>();
  const factories = new Map<number, Factory>();
  const deliveries: Delivery[] = [];
  const expiries: number[] = [];
  const programs = new Map(extractorProgramsFromPins(pins).map((p) => [p.pinId, p]));
  const routesFrom = new Map<number, PlanetRoute[]>();
  const routesTo = new Map<number, PlanetRoute[]>();
  const index = (map: Map<number, PlanetRoute[]>, key: number, route: PlanetRoute) => {
    const list = map.get(key);
    if (list) list.push(route);
    else map.set(key, [route]);
  };
  for (const r of routes) {
    index(routesFrom, r.source_pin_id, r);
    index(routesTo, r.destination_pin_id, r);
  }
  const routesOf = (pinId: number, typeId: number) =>
    (routesFrom.get(pinId) ?? []).filter((r) => r.content_type_id === typeId);
  const routed = (pinId: number, typeId: number) => routesOf(pinId, typeId).length > 0;

  try {
    for (const pin of pins) {
      const role = pinRole(pin);
      if (role === 'extractor') {
        const program = programs.get(pin.pin_id);
        const typeId = pin.extractor_details?.product_type_id;
        if (!program || !hasYieldBaseline(program) || typeId === undefined) return null;
        if (!routed(pin.pin_id, typeId)) return null;
        expiries.push(program.expiryTimeMs);
        extractorCycleYields(program, programCycleCount(program)).forEach((units, cycle) => {
          const atMs = program.installTimeMs + (cycle + 1) * program.cycleTimeMs;
          if (atMs > snapshotMs) {
            deliveries.push({ atMs, pinId: pin.pin_id, typeId, units: Math.floor(units) });
          }
        });
      } else if (role === 'factory') {
        const found = schematics.get(factorySchematicId(pin) ?? -1);
        if (!found) return null;
        const [outputTypeId, schematic] = found;
        const fed = schematic.inputs.every((i) =>
          routes.some((r) => r.destination_pin_id === pin.pin_id && r.content_type_id === i.typeID)
        );
        if (!fed || !routed(pin.pin_id, outputTypeId)) return null;
        const startedMs = pin.last_cycle_start ? Date.parse(pin.last_cycle_start) : NaN;
        const doneAtMs = startedMs + schematic.cycleTime * 1000;
        const running = doneAtMs > snapshotMs;
        factories.set(pin.pin_id, {
          pinId: pin.pin_id,
          schematic,
          outputTypeId,
          buffer: new Map((pin.contents ?? []).map((c) => [c.type_id, c.amount])),
          doneAtMs: running ? doneAtMs : null,
          ran: running,
          dryAtMs: null,
          missingTypeId: null,
        });
      } else {
        const kind = pi.infrastructure.pinKindByTypeId[String(pin.type_id)];
        const capacityM3 = commandCenters.has(pin.type_id)
          ? COMMAND_CENTER_M3
          : kind && pi.infrastructure.pins[kind]?.capacity;
        if (!capacityM3) return null;
        const contents = pin.contents ?? [];
        stores.set(pin.pin_id, {
          pinId: pin.pin_id,
          typeId: pin.type_id,
          capacityM3,
          usedM3: contents.reduce((sum, c) => sum + c.amount * volume(c.type_id), 0),
          units: new Map(contents.map((c) => [c.type_id, c.amount])),
          fullAtMs: null,
        });
      }
    }

    const lastExpiryMs = Math.max(0, ...expiries);
    const extracting = lastExpiryMs > snapshotMs;
    const horizonMs = extracting ? lastExpiryMs : nowMs + FORECAST_MAX_AGE_MS;
    deliveries.sort((a, b) => a.atMs - b.atMs);

    const needOf = (factory: Factory, typeId: number) =>
      factory.schematic.inputs.find((i) => i.typeID === typeId)?.quantity ?? 0;

    const toFactory = (factory: Factory, typeId: number, units: number): number => {
      const have = factory.buffer.get(typeId) ?? 0;
      const taken = Math.max(0, Math.min(units, needOf(factory, typeId) - have));
      factory.buffer.set(typeId, have + taken);
      return taken;
    };

    const toStore = (store: Store, typeId: number, units: number, atMs: number) => {
      const room = Math.max(
        0,
        Math.floor((store.capacityM3 - store.usedM3) / volume(typeId) + 1e-6)
      );
      const taken = Math.min(units, room);
      store.units.set(typeId, (store.units.get(typeId) ?? 0) + taken);
      store.usedM3 += taken * volume(typeId);
      if (units > 0 && units >= room) store.fullAtMs ??= atMs;
    };

    const send = (pinId: number, typeId: number, units: number, atMs: number) => {
      const out = routesOf(pinId, typeId);
      let left = units;
      for (const r of out) {
        const factory = factories.get(r.destination_pin_id);
        if (factory) left -= toFactory(factory, typeId, Math.min(left, r.quantity));
      }
      const toStorage = out.filter((r) => stores.has(r.destination_pin_id));
      toStorage.forEach((r, index) => {
        const share = index === toStorage.length - 1 ? left : Math.min(left, r.quantity);
        toStore(stores.get(r.destination_pin_id)!, typeId, share, atMs);
        left -= share;
      });
    };

    const pull = (factory: Factory) => {
      for (const r of routesTo.get(factory.pinId) ?? []) {
        const store = stores.get(r.source_pin_id);
        if (!store) continue;
        const held = store.units.get(r.content_type_id) ?? 0;
        const taken = toFactory(factory, r.content_type_id, held);
        store.units.set(r.content_type_id, held - taken);
        if (taken > 0) store.usedM3 -= taken * volume(r.content_type_id);
      }
    };

    const missingInput = (factory: Factory) =>
      factory.schematic.inputs.find((i) => (factory.buffer.get(i.typeID) ?? 0) < i.quantity)
        ?.typeID ?? null;

    const step = (atMs: number) => {
      for (const factory of factories.values()) {
        pull(factory);
        if (factory.doneAtMs !== null) continue;
        const missing = missingInput(factory);
        if (missing === null) {
          factory.buffer.clear();
          factory.doneAtMs = atMs + factory.schematic.cycleTime * 1000;
          factory.ran = true;
          pull(factory);
        }
      }
    };

    for (const r of routes) {
      const store = stores.get(r.destination_pin_id);
      if (store && store.capacityM3 - store.usedM3 < volume(r.content_type_id)) {
        store.fullAtMs = snapshotMs;
      }
    }

    step(snapshotMs);
    const idleAtStart = [...factories.values()]
      .filter((f) => !f.ran)
      .map((f) => [f, missingInput(f)] as const);

    let next = 0;
    for (;;) {
      let atMs = deliveries[next]?.atMs ?? Infinity;
      for (const f of factories.values()) atMs = Math.min(atMs, f.doneAtMs ?? Infinity);
      if (atMs > horizonMs) break;
      while (deliveries[next]?.atMs === atMs) {
        const d = deliveries[next++]!;
        send(d.pinId, d.typeId, d.units, atMs);
      }
      const finished = [...factories.values()].filter((f) => f.doneAtMs === atMs);
      for (const f of finished) {
        f.doneAtMs = null;
        send(f.pinId, f.outputTypeId, f.schematic.quantity, atMs);
      }
      step(atMs);
      for (const f of finished) {
        if (f.doneAtMs !== null || f.dryAtMs !== null) continue;
        f.dryAtMs = atMs;
        f.missingTypeId = missingInput(f);
      }
    }

    for (const [f, missing] of idleAtStart) {
      if (f.ran) continue;
      f.dryAtMs = snapshotMs;
      f.missingTypeId = missing;
    }

    const groups = new Map<number, ForecastFactoryGroup>();
    for (const f of factories.values()) {
      const { schematicId } = f.schematic;
      const group = groups.get(schematicId) ?? {
        schematicId,
        outputTypeId: f.outputTypeId,
        count: 0,
        dryAtMs: null,
        missingTypeId: null,
      };
      group.count += 1;
      if (f.dryAtMs !== null && (group.dryAtMs === null || f.dryAtMs < group.dryAtMs)) {
        group.dryAtMs = f.dryAtMs;
        group.missingTypeId = f.missingTypeId;
      }
      groups.set(schematicId, group);
    }

    return {
      snapshotMs,
      horizonMs,
      hasExtractors: extracting,
      fills: [...stores.values()]
        .flatMap((s) =>
          s.fullAtMs === null ? [] : [{ pinId: s.pinId, typeId: s.typeId, atMs: s.fullAtMs }]
        )
        .sort((a, b) => a.atMs - b.atMs),
      factories: [...groups.values()],
    };
  } catch {
    return null;
  }
}

export function forecastHoursToFull(forecast: ColonyForecast, nowMs: number): number | null {
  const first = forecast.fills[0];
  return first ? (first.atMs - nowMs) / HOUR_MS : null;
}
