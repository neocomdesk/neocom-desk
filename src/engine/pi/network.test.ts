import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PiData } from '@/sde/types';
import { planNetwork, type NetworkColony } from './network';

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;

const BACTERIA = 2393;
const REACTIVE_METALS = 2398;
const WATER = 3645;
const PLASMOIDS = 2389;
const TEST_CULTURES = 2319;
const WATER_COOLED_CPU = 2328;
const NANITES = 2463;
const SUPERCONDUCTORS = 9838;

const PRICES: Record<number, number> = {
  [BACTERIA]: 490,
  [REACTIVE_METALS]: 392.2,
  [WATER]: 513.9,
  [PLASMOIDS]: 600.2,
  [TEST_CULTURES]: 10_000,
  [WATER_COOLED_CPU]: 7_600,
  [NANITES]: 8_500,
  [SUPERCONDUCTORS]: 11_280,
};

const ROOMY = { cpu: 100_000, powergrid: 100_000 };

function colony(planetId: number, typeId: number, unitsPerHour: number): NetworkColony {
  return {
    planetId,
    exportablePerHour: new Map([[typeId, unitsPerHour]]),
    spare: ROOMY,
    newLinkCost: { cpu: 30, powergrid: 21 },
  };
}

const EFA: NetworkColony[] = [
  colony(40_246_311, BACTERIA, 141.34),
  colony(40_246_332, REACTIVE_METALS, 162.08),
  colony(40_246_354, WATER, 226.69),
  colony(40_246_380, PLASMOIDS, 264.42),
];

const options = {
  colonies: EFA,
  infrastructure: pi.infrastructure,
  prices: PRICES,
  taxRate: 0,
  salesTaxPct: 0,
};

describe('planNetwork', () => {
  it('finds the P2 two colonies can make that neither can make alone', () => {
    const plan = planNetwork(options, pi);
    const names = plan.map((line) => line.name);
    expect(names).toContain('Superconductors');
    expect(names).toContain('Nanites');
  });

  it('ranks by what a factory earns, and spends the scarcest input on the best', () => {
    const plan = planNetwork(options, pi);
    expect(plan[0].name).toBe('Superconductors');
    expect(plan[0].marginPerHour).toBeGreaterThan(plan[1].marginPerHour);
    const superconductors = plan[0];
    expect(superconductors.factories).toBe(5);
    const total = plan.reduce((sum, line) => sum + line.marginPerHour, 0);
    expect(Math.round(total)).toBe(80_816);
  });

  it('never allocates a P1 twice', () => {
    const plan = planNetwork(options, pi);
    const drawn = new Map<number, number>();
    for (const line of plan) {
      for (const input of line.inputs) {
        drawn.set(input.typeId, (drawn.get(input.typeId) ?? 0) + input.unitsPerHour);
      }
    }
    expect(drawn.get(WATER) ?? 0).toBeLessThanOrEqual(226.69 + 1e-6);
    expect(drawn.get(BACTERIA) ?? 0).toBeLessThanOrEqual(141.34 + 1e-6);
  });

  it('names where every input comes from, and which are already on the host', () => {
    const plan = planNetwork(options, pi);
    const line = plan[0];
    const sources = new Set(line.inputs.map((input) => input.fromPlanetId));
    expect(sources.size).toBe(2);
    expect(sources).toContain(line.hostPlanetId);
    expect(line.inputs.filter((input) => input.source === 'local')).toHaveLength(1);
  });

  it('will not put factories on a colony that has no budget for them', () => {
    const tight = EFA.map((entry, i) =>
      i === 2 ? entry : { ...entry, spare: { cpu: 100, powergrid: 100 } }
    );
    const plan = planNetwork({ ...options, colonies: tight }, pi);
    for (const line of plan) expect(line.hostPlanetId).toBe(40_246_354);
  });

  it('never spends the same colony’s budget twice', () => {
    const oneRoomyHost = EFA.map((entry, i) =>
      i === 0
        ? {
            ...entry,
            spare: { cpu: 4 * 530, powergrid: 4 * 721 },
            newLinkCost: { cpu: 30, powergrid: 21 },
          }
        : { ...entry, spare: { cpu: 0, powergrid: 0 } }
    );
    const plan = planNetwork({ ...options, colonies: oneRoomyHost }, pi);
    const onHost = plan
      .filter((line) => line.hostPlanetId === 40_246_311)
      .reduce((sum, line) => sum + line.factories, 0);
    expect(onHost).toBeLessThanOrEqual(4);
    expect(onHost).toBeGreaterThan(0);
  });

  it('offers nothing when no colony has room', () => {
    const full = EFA.map((entry) => ({ ...entry, spare: { cpu: 0, powergrid: 0 } }));
    const plan = planNetwork({ ...options, colonies: full }, pi);
    expect(plan).toEqual([]);
  });

  it('leaves a type the hub does not quote unpriced rather than valuing it at zero', () => {
    const rest = Object.fromEntries(
      Object.entries(PRICES).filter(([typeId]) => Number(typeId) !== SUPERCONDUCTORS)
    );
    const plan = planNetwork({ ...options, prices: rest }, pi);
    expect(plan.map((line) => line.name)).not.toContain('Superconductors');
  });

  it('says nothing about a P2 one colony could already make by itself', () => {
    const selfSufficient: NetworkColony[] = [
      {
        planetId: 1,
        exportablePerHour: new Map([
          [BACTERIA, 200],
          [WATER, 200],
        ]),
        spare: ROOMY,
        newLinkCost: null,
      },
    ];
    const plan = planNetwork({ ...options, colonies: selfSufficient }, pi);
    expect(plan).toEqual([]);
  });

  it('charges the customs office on the way in and on the way out', () => {
    const free = planNetwork(options, pi);
    const taxed = planNetwork({ ...options, taxRate: 0.1 }, pi);
    const best = (plan: typeof free) => plan.find((line) => line.name === 'Superconductors');
    expect(best(taxed)?.marginPerHour).toBeLessThan(best(free)?.marginPerHour ?? 0);
  });

  it('drops a candidate the tax turns unprofitable rather than recommending a loss', () => {
    const plan = planNetwork({ ...options, taxRate: 0.9 }, pi);
    for (const line of plan) expect(line.marginPerHour).toBeGreaterThan(0);
  });

  it('nets sales tax off a candidate’s revenue, lowering its margin', () => {
    const untaxed = planNetwork(options, pi);
    const taxed = planNetwork({ ...options, salesTaxPct: 7.5 }, pi);
    const best = (plan: typeof untaxed) => plan.find((line) => line.name === 'Superconductors');
    expect(best(taxed)?.marginPerHour).toBeLessThan(best(untaxed)?.marginPerHour ?? 0);
  });

  it('never names a planet for more material than that planet makes', () => {
    const split: NetworkColony[] = [
      colony(1, BACTERIA, 200),
      colony(2, REACTIVE_METALS, 60),
      colony(3, REACTIVE_METALS, 100),
    ];
    const plan = planNetwork({ ...options, colonies: split }, pi);
    const made = new Map([
      [1, new Map([[BACTERIA, 200]])],
      [2, new Map([[REACTIVE_METALS, 60]])],
      [3, new Map([[REACTIVE_METALS, 100]])],
    ]);
    const drawn = new Map<string, number>();
    for (const line of plan) {
      for (const input of line.inputs) {
        const key = `${input.fromPlanetId}:${input.typeId}`;
        drawn.set(key, (drawn.get(key) ?? 0) + input.unitsPerHour);
      }
    }
    for (const [key, units] of drawn) {
      const [planetId, typeId] = key.split(':').map(Number);
      expect(units).toBeLessThanOrEqual((made.get(planetId)?.get(typeId) ?? 0) + 1e-6);
    }
    const nanites = plan.find((entry) => entry.name === 'Nanites');
    expect(nanites?.inputs.filter((input) => input.typeId === REACTIVE_METALS).length).toBe(2);
  });

  it('has nothing to say about a single colony, or none', () => {
    expect(planNetwork({ ...options, colonies: [] }, pi)).toEqual([]);
    expect(planNetwork({ ...options, colonies: [EFA[0]] }, pi)).toEqual([]);
  });
});

describe('planNetwork across systems', () => {
  const SPLIT: NetworkColony[] = EFA.map((colony, i) => ({
    ...colony,
    taxRate: i < 2 ? 0.2 : 0,
  }));

  it('puts the factories behind the kinder customs office', () => {
    const plan = planNetwork({ ...options, colonies: SPLIT }, pi);
    expect(plan.length).toBeGreaterThan(0);
    const cheap = SPLIT.filter((colony) => colony.taxRate === 0).map((c) => c.planetId);
    for (const line of plan) {
      expect(cheap).toContain(line.hostPlanetId);
    }
  });

  it('prices a line at its host’s rate, not the set’s best', () => {
    const dear = EFA.map((colony) => ({ ...colony, taxRate: 0.2 }));
    const free = EFA.map((colony) => ({ ...colony, taxRate: 0 }));
    const taxed = planNetwork({ ...options, colonies: dear }, pi);
    const untaxed = planNetwork({ ...options, colonies: free }, pi);
    const best = (plan: typeof taxed) => plan.find((line) => line.name === 'Superconductors');
    expect(best(taxed)?.marginPerHour).toBeLessThan(best(untaxed)?.marginPerHour ?? 0);
  });

  it('falls back to the shared rate for a colony that carries none', () => {
    const plan = planNetwork({ ...options, taxRate: 0.1 }, pi);
    const withRates = planNetwork(
      {
        ...options,
        taxRate: 0.9,
        colonies: EFA.map((colony) => ({ ...colony, taxRate: 0.1 })),
      },
      pi
    );
    expect(plan.map((line) => line.name)).toEqual(withRates.map((line) => line.name));
  });

  it('offers nothing when there is room but no margin', () => {
    const gouged = EFA.map((colony) => ({ ...colony, taxRate: 0.9 }));
    const plan = planNetwork({ ...options, colonies: gouged }, pi);
    expect(plan).toEqual([]);
  });
});

describe('planNetwork — sourced material pricing', () => {
  it('prices a self-supplied input at the bid, never the ask, even split across colonies', () => {
    const twoColonies: NetworkColony[] = [colony(1, PLASMOIDS, 1_000), colony(2, WATER, 1_000)];
    const prices = { ...PRICES };
    const revenuePrices: Record<number, number> = { ...PRICES, [WATER]: 100 };
    const plan = planNetwork(
      {
        colonies: twoColonies,
        infrastructure: pi.infrastructure,
        prices,
        revenuePrices,
        taxRate: 0,
        salesTaxPct: 0,
      },
      pi
    );
    const superconductors = plan.find((line) => line.name === 'Superconductors');
    expect(superconductors).toBeDefined();
    const expectedMarginPerUnit =
      revenuePrices[SUPERCONDUCTORS] - 8 * revenuePrices[PLASMOIDS] - 8 * revenuePrices[WATER];
    expect(superconductors!.marginPerHour).toBeCloseTo(
      expectedMarginPerUnit * superconductors!.unitsPerHour,
      6
    );
  });

  it('pays import customs only on what is hauled in, and forgoes the sale of what is on the host', () => {
    const plan = planNetwork(
      {
        ...options,
        colonies: [colony(1, PLASMOIDS, 40), { ...colony(2, WATER, 40), newLinkCost: null }],
        revenuePrices: PRICES,
        taxRate: 0.1,
        salesTaxPct: 10,
      },
      pi
    );
    const line = plan.find((each) => each.typeId === SUPERCONDUCTORS)!;
    const local = line.hostPlanetId === 1 ? PLASMOIDS : WATER;
    const routed = local === WATER ? PLASMOIDS : WATER;
    const earned = 5 * (PRICES[SUPERCONDUCTORS] * 0.9 - 0.1 * 7_200);
    const forgone = 40 * (PRICES[local] * 0.9 - 0.1 * 400);
    const hauled = 40 * (PRICES[routed] * 0.9 + 0.1 * 400 * 0.5);
    expect(line.factories).toBe(1);
    expect(line.marginPerHour).toBeCloseTo(earned - forgone - hauled, 6);
  });
});
