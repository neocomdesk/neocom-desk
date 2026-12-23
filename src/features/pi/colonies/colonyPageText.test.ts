import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  coloniesViewSeed,
  colonyRowSeed,
  restartStepSeed,
  SEED_NOW,
  seedHours,
  supplyRunSeed,
} from './coloniesPageTestSeeds';
import {
  extractorFact,
  forecastLineText,
  headlineText,
  stepText,
  supplyPlannedText,
  todoText,
  whenText,
  type ColonyNames,
} from './colonyPageText';

const t = i18n.t.bind(i18n);
const TYPES: Record<number, string> = {
  2268: 'Aqueous Liquids',
  2309: 'Ionic Solutions',
  2390: 'Electrolytes',
  3645: 'Water',
  9832: 'Coolant',
};
const names: ColonyNames = {
  planet: (id) => `Planet ${id}`,
  type: (id) => TYPES[id],
  pilot: (id) => `Pilot ${id}`,
};
const nextDue = (hours: number) =>
  coloniesViewSeed([], {
    next: { key: '1:101', planetId: 101, kind: 'restart', atMs: seedHours(hours) },
  });

describe('headlineText', () => {
  it('counts what is due, alts apart', () => {
    const view = coloniesViewSeed([]);
    const due = (own: number, alts: number, altCharacters: number) =>
      headlineText({ ...view, due: { own, alts, altCharacters } }, SEED_NOW, t);
    expect(due(2, 0, 0)).toBe('2 colonies need you now');
    expect(due(2, 2, 2)).toBe('2 colonies need you now, and 2 on 2 alts');
  });

  it('says today, tomorrow or the day by EVE date, not by hours away', () => {
    expect(headlineText(nextDue(1), SEED_NOW, t)).toMatch(/today.*23:42/);
    expect(headlineText(nextDue(2), SEED_NOW, t)).toMatch(/tomorrow.*00:42/);
    expect(headlineText(nextDue(40), SEED_NOW, t)).toMatch(/Thu.*14:42/);
  });

  it('does not promise a quiet spell while a colony is unmeasured', () => {
    const view = coloniesViewSeed([], { nextBlockedBy: 'unmeasured' });
    expect(headlineText(view, SEED_NOW, t)).not.toBe(
      headlineText(coloniesViewSeed([]), SEED_NOW, t)
    );
  });
});

describe('row and step lines', () => {
  it('joins two jobs into one sentence', () => {
    const restart = restartStepSeed().part;
    const factory = {
      kind: 'add-factories',
      productTypeId: 9832,
      count: 1,
      existing: 1,
      fromPlanetIds: [105],
      needsRemoval: false,
      planned: false,
    } as const;
    expect(todoText([restart, factory], names, t)).toBe(
      'Restart the extractor, add a second Coolant factory'
    );
    expect(stepText(restartStepSeed({ part: factory }), SEED_NOW, names, t)).toBe(
      'Add a second Coolant factory, using the surplus from Planet 105'
    );
    expect(todoText([], names, t)).toBeNull();
  });

  it('says when it stopped or stops, with the EVE time apart', () => {
    const when = (kind: 'stopped' | 'stops', hours: number) =>
      whenText(
        colonyRowSeed({ when: { kind, atMs: seedHours(hours), tone: 'danger' } }),
        SEED_NOW,
        t
      );
    expect(when('stopped', -3)).toEqual({ text: 'Stopped 3 h ago', at: 'Tue 19:42' });
    expect(when('stops', 6)).toEqual({ text: 'Stops in 6 h', at: 'Wed 04:42' });
  });
});

describe('opened row lines', () => {
  it('names the input that ran dry or will', () => {
    const line = (hours: number) =>
      forecastLineText(
        {
          kind: 'factories',
          schematicId: 1,
          typeId: 9832,
          count: 1,
          atMs: seedHours(hours),
          missingTypeId: 2390,
          untilStop: false,
          tone: 'warning',
        },
        SEED_NOW,
        names,
        t
      );
    expect(line(18)).toEqual({
      name: '1 factory: Coolant',
      text: 'Runs dry in 18 h, out of Electrolytes',
      at: 'Wed 16:42',
    });
    expect(line(-3).text).toBe('Ran dry, out of Electrolytes');
  });

  it('describes a stopped extractor', () => {
    expect(
      extractorFact(
        {
          count: 1,
          resourceTypeIds: [2268],
          headsEach: 9,
          heads: 9,
          stopMs: seedHours(-3),
          stopped: 1,
        },
        SEED_NOW,
        names,
        t
      )
    ).toBe('Aqueous Liquids, 9 heads, stopped');
  });
});

describe('supplyPlannedText', () => {
  const planned = (existing: number) =>
    supplyRunSeed({ planned: [{ key: '1:101', productTypeId: 9832, count: 1, existing }] }).planned;

  it('says second only when there is one already', () => {
    expect(supplyPlannedText(planned(1), names, t)).toContain('second Coolant');
    expect(supplyPlannedText(planned(0), names, t)).not.toContain('second');
    expect(supplyPlannedText([], names, t)).toBeUndefined();
  });
});
