import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PiData } from '@/sde/types';
import type { PlanetAdvice } from './systemPlanetModel';
import { networkColonies, type NetworkModelInput } from './networkModel';
import { planNetwork } from '@/engine/pi/network';

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;

const MICROORGANISMS = 2073;
const AQUEOUS_LIQUIDS = 2268;
const BACTERIA = 2393;
const WATER = 3645;
const TEST_CULTURES = 2319;
const BACTERIA_SCHEMATIC = 131;
const WATER_SCHEMATIC = 121;
const NANITES = 2463;
const NANITES_SCHEMATIC = 78;

const PRICES: Record<number, number> = {
  [MICROORGANISMS]: 12,
  [AQUEOUS_LIQUIDS]: 12,
  [BACTERIA]: 490,
  [WATER]: 513.9,
  [TEST_CULTURES]: 10_000,
};

function built(
  planetId: number,
  schematicId: number,
  resource: number,
  extraction: number,
  pins: number,
  overrides: { load?: { cpu: number; powergrid: number } } = {}
): PlanetAdvice {
  return {
    kind: 'built',
    planetId,
    name: `Planet ${planetId}`,
    planetType: 'temperate',
    colony: {
      upgradeLevel: 4,
      budget: { cpu: 21_315, powergrid: 17_000 },
      lastUpdate: '2026-09-06T00:00:00Z',
      detailLoaded: true,
      pinLoad: {
        counts: { extractorControlUnit: 1, basic: pins, launchpad: 1 },
        extractorHeads: 10,
        load: overrides.load ?? { cpu: 5_000, powergrid: 8_000 },
        linkLoad: { cpu: 100, powergrid: 80 },
        newLinkLoad: { cpu: 30, powergrid: 21 },
        linkCount: 4,
        unknownTypeIds: [],
      },
      extractors: [{ pinId: 1, productTypeId: resource, ratePerHour: extraction, expiryMs: null }],
      extractedPerHour: [{ typeId: resource, unitsPerHour: extraction }],
      stoppedExtraction: null,
      production: [{ schematicId, count: pins }],
      linkCount: 4,
      hasUnverifiedExtractors: false,
    },
  };
}

const PAIR: PlanetAdvice[] = [
  built(1, BACTERIA_SCHEMATIC, MICROORGANISMS, 30_000, 5),
  built(2, WATER_SCHEMATIC, AQUEOUS_LIQUIDS, 30_000, 5),
];

const input = { advice: PAIR, pi };

function plan(from: NetworkModelInput) {
  return planNetwork(
    {
      colonies: networkColonies(from),
      infrastructure: from.pi.infrastructure,
      prices: PRICES,
      taxRate: 0,
      salesTaxPct: 0,
    },
    from.pi
  );
}

describe('networkColonies', () => {
  it('measures each colony at what its extraction actually feeds', () => {
    const colonies = networkColonies(input);
    expect(colonies).toHaveLength(2);
    expect(colonies[0].exportablePerHour.get(BACTERIA)).toBeCloseTo(200, 6);
  });

  it('routes only the material that exists, not what the pins could take', () => {
    const starved = [built(1, BACTERIA_SCHEMATIC, MICROORGANISMS, 30_000, 8), PAIR[1]];
    const colonies = networkColonies({ ...input, advice: starved });
    expect(colonies[0].exportablePerHour.get(BACTERIA)).toBeCloseTo(200, 6);
  });

  it('offers the budget the unfed factories are holding', () => {
    const starved = [built(1, BACTERIA_SCHEMATIC, MICROORGANISMS, 30_000, 8), PAIR[1]];
    const lean = networkColonies(input);
    const fat = networkColonies({ ...input, advice: starved });
    expect(fat[0].spare.powergrid - lean[0].spare.powergrid).toBeCloseTo(3 * 800, 6);
  });

  it('leaves out a colony whose detail never loaded rather than calling it empty', () => {
    const unread = PAIR.map((entry, i) =>
      i === 0 && entry.kind === 'built'
        ? { ...entry, colony: { ...entry.colony, detailLoaded: false } }
        : entry
    );
    expect(networkColonies({ ...input, advice: unread })).toHaveLength(1);
  });

  it('leaves out a colony whose links could not be priced', () => {
    const unpriced = PAIR.map((entry, i) =>
      i === 0 && entry.kind === 'built'
        ? {
            ...entry,
            colony: { ...entry.colony, pinLoad: { ...entry.colony.pinLoad, linkLoad: null } },
          }
        : entry
    );
    expect(networkColonies({ ...input, advice: unpriced })).toHaveLength(1);
  });

  it('never offers a negative budget on a colony that is over its own', () => {
    const over = [
      built(1, BACTERIA_SCHEMATIC, MICROORGANISMS, 30_000, 5, {
        load: { cpu: 30_000, powergrid: 30_000 },
      }),
      PAIR[1],
    ];
    const colonies = networkColonies({ ...input, advice: over });
    expect(colonies[0].spare.cpu).toBeGreaterThanOrEqual(0);
    expect(colonies[0].spare.powergrid).toBeGreaterThanOrEqual(0);
  });

  it('ignores planets with no colony on them', () => {
    const withUnbuilt: PlanetAdvice[] = [
      ...PAIR,
      { kind: 'unbuilt', planetId: 9, name: 'Planet 9', planetType: 'barren', localResources: [] },
      { kind: 'uncolonisable', planetId: 10, name: 'Planet 10', planetType: null },
    ];
    expect(networkColonies({ ...input, advice: withUnbuilt })).toHaveLength(2);
  });
});

describe('a colony whose own factories eat what it makes', () => {
  function nanitesOverBacteria(): PlanetAdvice {
    const base = built(1, BACTERIA_SCHEMATIC, MICROORGANISMS, 6_865, 4);
    if (base.kind !== 'built') throw new Error('unreachable');
    return {
      ...base,
      colony: {
        ...base.colony,
        production: [
          { schematicId: BACTERIA_SCHEMATIC, count: 4 },
          { schematicId: NANITES_SCHEMATIC, count: 8 },
        ],
      },
    };
  }

  const withWater: PlanetAdvice[] = [nanitesOverBacteria(), PAIR[1]];

  it('has no Bacteria to offer the plan, though it makes some', () => {
    const colonies = networkColonies({ ...input, advice: withWater });
    const efa = colonies.find((colony) => colony.planetId === 1);
    expect(efa?.exportablePerHour.has(BACTERIA)).toBe(false);
    expect(efa?.exportablePerHour.get(NANITES)).toBeCloseTo(8 * 5, 6);
  });

  it('is never offered a Test Cultures facility on Bacteria it cannot spare', () => {
    const opportunities = plan({ ...input, advice: withWater });
    expect(opportunities.some((line) => line.name === 'Test Cultures')).toBe(false);
  });

  it('still places a facility when the Bacteria really is spare', () => {
    const opportunities = plan({ ...input, advice: PAIR });
    expect(opportunities.some((line) => line.name === 'Test Cultures')).toBe(true);
  });
});
