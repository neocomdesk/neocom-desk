import { describe, expect, it } from 'vitest';
import type { KillIndexEntry, KillRow, LossRow } from '../../../functions/src/killIndexKeys';
import { MAX_LOSSES_COMPARED } from '../../../functions/src/lossFits';
import { activeWeek, corpmatesFit, ownFit, shipsUsed } from './shipUse';

const PILOT = 91;
const SABRE = 22456;
const KIKIMORA = 49711;
const POD = 670;
const CHARGE = 999;
const AMARR = 30002187;
const START = Date.UTC(2026, 11, 20, 18, 0) / 60_000;

const isModule = (typeId: number) => typeId !== CHARGE;
const fit = (...modules: number[]) => modules.flatMap((typeId, i) => [11 + i, typeId]);
const FIT_A = fit(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);
const FIT_A2 = fit(1, 2, 3, 4, 5, 6, 7, 8, 9, 99);
const FIT_B = fit(21, 22, 23, 24, 25, 26, 27, 28, 29, 30);

const loss = (
  id: number,
  ship: number,
  modules: number[],
  over: Partial<{ minute: number; system: number; pilot: number }> = {}
): LossRow => [
  id,
  over.minute ?? START,
  over.system ?? AMARR,
  ship,
  4,
  modules,
  over.pilot ?? PILOT,
  98,
  99,
];
const kill = (id: number, ship: number, minute = START, victim = 587): KillRow => [
  id,
  minute,
  AMARR,
  victim,
  5,
  0,
  3,
  [ship, 1],
];
const entry = (kills: KillRow[], losses: LossRow[]): KillIndexEntry => ({ kills, losses });

describe('shipsUsed', () => {
  it('counts kills and losses per hull, most used first, without pods or unknown hulls', () => {
    const ships = shipsUsed(
      entry(
        [kill(1, SABRE), kill(2, SABRE), kill(3, KIKIMORA), kill(4, 0), kill(5, POD)],
        [loss(6, KIKIMORA, []), loss(7, KIKIMORA, []), loss(8, POD, [])]
      )
    );
    expect(ships.map((s) => [s.shipTypeId, s.kills, s.losses])).toEqual([
      [KIKIMORA, 1, 2],
      [SABRE, 2, 0],
    ]);
  });

  it("does not count a victim's pod as a second kill", () => {
    expect(shipsUsed(entry([kill(1, SABRE), kill(2, SABRE, START, POD)], []))[0].kills).toBe(1);
  });
});

describe('ownFit', () => {
  const sabreFit = (...losses: LossRow[]) => ownFit(entry([], losses), SABRE, isModule);

  it('picks the fit most losses share and links the newest of them', () => {
    expect(
      sabreFit(
        loss(9, SABRE, FIT_B),
        loss(8, SABRE, FIT_A2),
        loss(7, SABRE, FIT_A),
        loss(6, KIKIMORA, FIT_A)
      )
    ).toEqual({ killmailId: 8, alike: 2, of: 3, source: 'own' });
  });

  it('falls back to the newest loss when no two are alike', () => {
    expect(sabreFit(loss(8, SABRE, FIT_A), loss(9, SABRE, FIT_B))).toEqual({
      killmailId: 9,
      alike: 1,
      of: 2,
      source: 'own',
    });
  });

  it('ignores loaded charges, and counts an unfitted loss as one that is not alike', () => {
    expect(
      sabreFit(loss(9, SABRE, []), loss(8, SABRE, [11, CHARGE, ...FIT_A]), loss(7, SABRE, FIT_A))
    ).toEqual({ killmailId: 8, alike: 2, of: 3, source: 'own' });
    expect(sabreFit(loss(9, SABRE, []))).toBeNull();
  });

  it('compares only the newest losses of a pilot with very many', () => {
    const many = Array.from({ length: MAX_LOSSES_COMPARED + 50 }, (_, i) =>
      loss(i + 1, SABRE, FIT_A)
    );
    expect(sabreFit(...many)).toMatchObject({ killmailId: many.length, of: MAX_LOSSES_COMPARED });
  });
});

describe('corpmatesFit', () => {
  const pilot = entry([kill(1, SABRE)], []);
  const mate = (id: number, modules: number[], over = {}) =>
    loss(id, SABRE, modules, { pilot: 50 + id, ...over });
  const read = (...losses: LossRow[]) => corpmatesFit(pilot, losses, PILOT, SABRE, isModule);

  it('reads the fit from mates lost in the same hull in the same fight', () => {
    expect(read(mate(3, FIT_A), mate(2, FIT_A2, { minute: START + 20 }))).toEqual({
      killmailId: 3,
      alike: 2,
      of: 2,
      source: 'corpmates',
    });
  });

  it('needs two mates alike, in the same system and close in time', () => {
    expect(read(mate(3, FIT_A))).toBeNull();
    expect(read(mate(3, FIT_A), mate(2, FIT_B))).toBeNull();
    expect(read(mate(3, FIT_A), mate(2, FIT_A, { system: 1 }))).toBeNull();
    expect(read(mate(3, FIT_A), mate(2, FIT_A, { minute: START - 31 }))).toBeNull();
    expect(read(mate(3, FIT_A), mate(2, FIT_A, { pilot: PILOT }))).toBeNull();
  });
});

describe('activeWeek', () => {
  it('counts kills and losses by UTC weekday and hour, pods left out', () => {
    const week = activeWeek(
      entry([kill(1, SABRE), kill(2, SABRE, START, POD)], [loss(3, SABRE, []), loss(4, POD, [])])
    );
    expect(week).toHaveLength(7);
    expect(week[0][18]).toBe(2);
    expect(week.flat().reduce((a, b) => a + b, 0)).toBe(2);
  });
});
