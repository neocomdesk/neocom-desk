import { describe, expect, it } from 'vitest';
import { colonyScope } from './colonyOwners';
import { runningProducts } from './colonies/colonyProducts';
import { buildPlanAdvice, hubBooks } from './planAdviceModel';
import {
  factoryOffers,
  offerId,
  offerLimit,
  plannedFactoryId,
  plannedOffers,
  togglePlanned,
} from './plannedFactory';
import {
  COOLANT,
  ELECTROLYTES,
  GAS,
  HOST,
  NO_PRICES,
  NULLSEC_SYSTEM,
  PRICES,
  WATER,
  barren,
  gas,
  host,
  pi,
  planInput,
} from './plan/planFixture.testutil';

const coolantOf = (input: ReturnType<typeof planInput>) =>
  factoryOffers(input).find((offer) => offer.productTypeId === COOLANT);

const todayOf = (input: ReturnType<typeof planInput>) => buildPlanAdvice(input).totals.todayPerDay!;

const PILOT_7 = colonyScope(undefined, 7);

describe('what a factory planet earns', () => {
  const importer = (rate: number, colonies = [host(), gas()]) => {
    const input = planInput(colonies);
    const snapshot = { ...input.snapshot, colonyRates: { [HOST]: rate } };
    return buildPlanAdvice({ ...input, snapshot }).colonies.find((c) => c.planetId === HOST)!
      .todayPerDay!;
  };

  it('never rises with its customs rate, whether the input is its own or bought', () => {
    const maker = host({ extracts: [], makes: [[COOLANT, 2]] });
    for (const colonies of [
      [host(), gas()],
      [maker, gas()],
      [maker, barren()],
    ]) {
      expect(importer(0.4, colonies)).toBeLessThan(importer(0.1, colonies));
    }
  });

  it('buys an input none of the planets make at the ask', () => {
    const books = hubBooks(PRICES, 5);
    const dearer = {
      ...books,
      prices: { ...books.prices, [ELECTROLYTES]: books.prices[ELECTROLYTES] + 100 },
    };
    const drop = (colonies: Parameters<typeof planInput>[0]) =>
      todayOf(planInput(colonies)) - todayOf(planInput(colonies, { books: dearer }));
    expect(drop([host(), barren()])).toBeCloseTo(960 * 100, 3);
    expect(drop([host(), gas()])).toBeCloseTo(0, 3);
  });

  it('rises across the planets by exactly the gain offered for a new factory', () => {
    const before = planInput();
    const after = planInput([
      host({
        makes: [
          [WATER, 2],
          [COOLANT, 2],
        ],
      }),
      gas(),
    ]);
    expect(todayOf(after) - todayOf(before)).toBeCloseTo(coolantOf(before)!.gainPerDay!, 2);
  });

  it('rises by the restart gain once a stopped planet runs again', () => {
    const stopped = planInput([host({ expiresInHours: -3 }), gas()]);
    const advice = buildPlanAdvice(stopped);
    const restart = advice.quickWins.find((win) => win.detail.kind === 'restart')!;
    const running = todayOf(planInput());
    expect(Math.abs(advice.totals.todayPerDay! + restart.gainPerDay! - running)).toBeLessThan(
      running * 0.02
    );
  });
});

describe('factoryOffers', () => {
  it('offers the one Coolant factory the unhauled Electrolytes still feed, with every input named', () => {
    const offer = coolantOf(planInput());
    expect(offer).toMatchObject({ planetId: HOST, factories: 1 });
    expect(offer!.unitsPerDay).toBeCloseTo(120, 6);
    expect(offer!.gainPerDay).toBeGreaterThan(0);
    const inputs = new Map(offer!.inputs.map((line) => [line.typeId, line]));
    expect(inputs.get(ELECTROLYTES)).toMatchObject({ fromPlanetId: GAS });
    expect(inputs.get(ELECTROLYTES)!.unitsPerDay).toBeCloseTo(960, 6);
    expect(inputs.get(WATER)).toMatchObject({ fromPlanetId: HOST });
  });

  it('offers nothing once the factories running today use all of the input', () => {
    expect(coolantOf(planInput([host(), gas({ makes: [[ELECTROLYTES, 1]] })]))).toBeUndefined();
  });

  it('lists exactly the network quick wins Colonies lists', () => {
    for (const colonies of [
      [host(), gas()],
      [host({ makes: [[WATER, 5]], qty: 6_600 }), gas()],
    ]) {
      const input = planInput(colonies);
      const wins = buildPlanAdvice(input).quickWins.flatMap((win) =>
        win.detail.kind === 'spare-room' &&
        win.detail.what === 'factories' &&
        win.detail.source === 'network'
          ? [[win.planetId, win.detail.productTypeId, win.detail.factories, win.gainPerDay]]
          : []
      );
      const offers = factoryOffers(input).map((offer) => [
        offer.planetId,
        offer.productTypeId,
        offer.factories,
        offer.gainPerDay,
      ]);
      expect(offers).toEqual(expect.arrayContaining(wins));
      expect(offers).toHaveLength(wins.length);
    }
  });

  it('without prices still offers more of what a planet makes, with no gain', () => {
    const offer = coolantOf(planInput(undefined, { books: hubBooks(NO_PRICES, 5) }));
    expect(offer).toMatchObject({ planetId: HOST, factories: 1, gainPerDay: null });
    expect(offer!.unitsPerDay).toBeCloseTo(120, 6);
    expect(offer!.inputs.map((line) => line.fromPlanetId).sort()).toEqual([HOST, GAS]);
  });

  it('does not route an input from another system', () => {
    expect(coolantOf(planInput([host(), gas({ system: NULLSEC_SYSTEM })]))).toBeUndefined();
    expect(
      coolantOf(
        planInput([host(), gas({ system: NULLSEC_SYSTEM })], { books: hubBooks(NO_PRICES, 5) })
      )
    ).toBeUndefined();
  });

  it('says whether the planet’s room or its inputs stop a further factory', () => {
    const enough = planInput();
    expect(offerLimit(enough, coolantOf(enough)!)).toBe('supply');
    const tight = planInput([host({ level: 4, heads: 6 }), gas()]);
    const offer = coolantOf(tight);
    expect(offer).toBeDefined();
    expect(offerLimit(tight, offer!)).toBe('room');
  });

  it('never offers two products the same units, or more than the planet has room for', () => {
    const PRECIOUS_METALS = 2399;
    const NOBLE_METALS = 2270;
    const input = planInput([
      host(),
      gas(),
      barren(),
      barren({
        id: 40000004,
        extracts: [NOBLE_METALS, NOBLE_METALS],
        makes: [[PRECIOUS_METALS, 2]],
      }),
    ]);
    const offers = factoryOffers(input);
    expect(offers.length).toBeGreaterThan(1);
    const sources = offers.flatMap((offer) =>
      offer.inputs.map((line) => `${line.fromPlanetId}:${line.typeId}`)
    );
    expect(new Set(sources).size).toBe(sources.length);
    const { advanced } = pi.infrastructure.pins;
    for (const colony of buildPlanAdvice(input).colonies) {
      const added = offers
        .filter((offer) => offer.planetId === colony.planetId)
        .reduce((sum, offer) => sum + offer.factories, 0);
      const spare = colony.setup.budget.powergrid - colony.setup.used.powergrid;
      expect(added * advanced.powergrid).toBeLessThanOrEqual(spare);
    }
  });

  it('answers once per input object', () => {
    const input = planInput();
    expect(factoryOffers(input)).toBe(factoryOffers(input));
  });
});

describe('planned ids', () => {
  it('names the pilot, the planet, the product and how many it has', () => {
    expect(plannedFactoryId(7, HOST, COOLANT, 1)).toBe(`7:${HOST}:${COOLANT}:1`);
  });

  it('retires once the factory is built: the next offer has a new id', () => {
    const feed = gas({ makes: [[ELECTROLYTES, 5]], qty: 6_600 });
    const offerAt = (count: number) =>
      coolantOf(
        planInput([
          host({
            qty: 6_600,
            makes: [
              [WATER, count + 1],
              [COOLANT, count],
            ],
          }),
          feed,
        ])
      )!;
    const [before, after] = [offerAt(1), offerAt(2)];
    expect([before.existing, after.existing]).toEqual([1, 2]);
    const planned = [offerId(PILOT_7, before)];
    expect(plannedOffers([before], PILOT_7, planned)).toEqual([before]);
    expect(plannedOffers([after], PILOT_7, planned)).toEqual([]);
  });

  it('is the same id from the pins Colonies counts', () => {
    const starved = host({
      makes: [
        [WATER, 2],
        [COOLANT, 1],
        [ELECTROLYTES, 2],
      ],
    });
    const unmade = host({ makes: [[WATER, 2]] });
    const counts = [host(), starved, unmade].map((colony) => {
      const input = planInput([colony, gas()]);
      const offer = coolantOf(input)!;
      const { pins } = input.snapshot.details.get(HOST)!;
      const made = runningProducts(pins, pi).find(({ typeId }) => typeId === COOLANT)?.count ?? 0;
      expect(offerId(PILOT_7, offer)).toBe(plannedFactoryId(7, HOST, COOLANT, made));
      return made;
    });
    expect(counts).toEqual([1, 1, 0]);
  });

  it('toggles an id and keeps the rest', () => {
    expect(togglePlanned(['a'], 'b')).toEqual(['a', 'b']);
    expect(togglePlanned(['a', 'b'], 'a')).toEqual(['b']);
  });
});
