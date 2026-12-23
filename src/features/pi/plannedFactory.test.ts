import { describe, expect, it } from 'vitest';
import { buildPlanAdvice, hubBooks } from './planAdviceModel';
import { factoryOffers, offerLimit, plannedFactoryId, togglePlanned } from './plannedFactory';
import {
  COOLANT,
  ELECTROLYTES,
  GAS,
  HOST,
  NO_PRICES,
  NULLSEC_SYSTEM,
  WATER,
  barren,
  gas,
  host,
  pi,
  planInput,
} from './plan/planFixture.testutil';

const coolantOf = (input: ReturnType<typeof planInput>) =>
  factoryOffers(input).find((offer) => offer.productTypeId === COOLANT);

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
  it('names the pilot, the planet and the product', () => {
    expect(plannedFactoryId(7, HOST, COOLANT)).toBe(`7:${HOST}:${COOLANT}`);
  });

  it('toggles an id and keeps the rest', () => {
    expect(togglePlanned(['a'], 'b')).toEqual(['a', 'b']);
    expect(togglePlanned(['a', 'b'], 'a')).toEqual(['b']);
  });
});
