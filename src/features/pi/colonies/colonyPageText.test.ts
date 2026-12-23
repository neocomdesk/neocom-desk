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
  extractorStatus,
  factoryItems,
  storageRoom,
  headlineText,
  stepText,
  supplyPlannedText,
  todoText,
  whenText,
  type ColonyNames,
} from './colonyPageText';
import type { ForecastView } from './coloniesView';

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
    expect(stepText(restartStepSeed({ part: factory }), SEED_NOW, names, t)).toEqual({
      text: 'Add a second Coolant factory',
      detail: 'Surplus from Planet 105',
    });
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

describe('opened row items', () => {
  const { facts } = colonyRowSeed();
  const dryAt = (hours: number | null, stopMs: number | null = null) =>
    factoryItems(
      {
        facts,
        forecast: {
          kind: 'lines',
          lines: [
            {
              kind: 'factories',
              schematicId: 1,
              typeId: 9832,
              count: 2,
              atMs: hours === null ? null : seedHours(hours),
              missingTypeId: hours === null ? null : 2390,
              stopMs,
              tone: 'warning',
            },
          ],
        },
      },
      SEED_NOW,
      names,
      t
    );

  it('names the input a factory ran out of or will', () => {
    expect(dryAt(18)).toEqual([
      {
        key: 1,
        typeId: 9832,
        name: '2× Coolant',
        status: {
          text: 'Runs dry in 18 h',
          detail: 'Needs Electrolytes · Wed\u00a016:42',
          tone: 'warning',
        },
      },
    ]);
    expect(dryAt(-3)[0].status?.text).toBe('Ran dry');
  });

  it('calls factories fed on a quiet colony, and claims nothing on an unreadable one', () => {
    const status = (forecast: ForecastView) =>
      factoryItems({ facts, forecast }, SEED_NOW, names, t).map((item) => [
        item.name,
        item.status?.text,
      ]);
    expect(status({ kind: 'quiet', reason: 'until-stop', stopMs: seedHours(40) })).toEqual([
      ['2× Water', 'Fed'],
    ]);
    expect(status({ kind: 'quiet', reason: 'stopped', stopMs: seedHours(-1) })).toEqual([
      ['2× Water', undefined],
    ]);
    expect(status({ kind: 'none', reason: 'too-old' })).toEqual([['2× Water', undefined]]);
  });

  it('never calls a factory fed once the extractors have stopped', () => {
    expect(dryAt(null, seedHours(40))[0].status?.text).toBe('Fed');
    expect(dryAt(null, seedHours(-3))[0].status).toBeNull();
  });

  it('says when storage has room, and claims nothing after the stop', () => {
    const room = (reason: 'until-stop' | 'stopped') =>
      storageRoom({ kind: 'quiet', reason, stopMs: 0 }, t);
    expect(room('until-stop')).toBe('Room until extractors stop');
    expect(room('stopped')).toBeNull();
    expect(storageRoom({ kind: 'quiet', reason: 'no-extractors', stopMs: null }, t)).toBe(
      'Room for 14 days or more'
    );
  });

  it('describes a stopped extractor and a running one', () => {
    const at = (hours: number) =>
      extractorStatus(
        {
          pinId: 1,
          resourceTypeId: 2268,
          heads: 9,
          stopMs: seedHours(hours),
          stopped: hours <= 0,
          soon: hours <= 24,
        },
        SEED_NOW,
        t
      );
    expect(at(-3)).toEqual({ text: 'Stopped', detail: '9 heads · Tue\u00a019:42', tone: 'danger' });
    expect(at(6)).toMatchObject({ text: 'Stops in 6 h', tone: 'warning' });
    expect(at(40).tone).toBe('dim');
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
