import { describe, expect, it } from 'vitest';
import { groupReport, REPORT_SHIPS } from './killGroupReport.js';
import type { KillRow, LossRow } from './killIndexKeys.js';

const THROUGH = '2026-12-22';
const END = Date.parse(`${THROUGH}T00:00:00Z`) / 60_000 + 1440;
const DAY = 1440;
const POD = 670;
const STRUCTURE = 35832;
const SABRE = 22456;
const MUNINN = 12015;
const facts = {
  isShip: (id: number) => id !== POD && id !== STRUCTURE,
  isModule: (id: number) => id < 900,
};
const FIT = [11, 1, 12, 2, 13, 3, 14, 4];

const kill = (id: number, back: number, ships: number[], victim = 587, system = 7): KillRow => [
  id,
  END - back * DAY,
  system,
  victim,
  5,
  0,
  20,
  ships,
];
const loss = (id: number, ship: number, pilot: number, fit = FIT, back = 1): LossRow => [
  id,
  END - back * DAY,
  7,
  ship,
  20,
  fit,
  pilot,
  1,
  2,
];
const report = (kills: KillRow[], losses: LossRow[]) =>
  groupReport({ kills, losses }, THROUGH, facts);

describe('groupReport', () => {
  it('sets the last 30 days beside the 30 before, without pods', () => {
    const { kills, losses } = report(
      [kill(1, 1, []), kill(2, 30, []), kill(3, 31, []), kill(4, 75, []), kill(5, 1, [], POD)],
      [loss(6, SABRE, 1), loss(7, POD, 1), loss(8, SABRE, 1, FIT, 40)]
    );
    expect(kills).toEqual([2, 1]);
    expect(losses).toEqual([1, 1]);
  });

  it('counts a fleet kill once for each hull flown on it, and leaves out structures', () => {
    const { ships } = report(
      [kill(1, 1, [MUNINN, 12, SABRE, 2]), kill(2, 1, [MUNINN, 9, POD, 1])],
      [loss(3, SABRE, 1), loss(4, SABRE, 2), loss(5, STRUCTURE, 0)]
    );
    expect(ships.map(([id, kills, losses]) => [id, kills, losses])).toEqual([
      [SABRE, 1, 2],
      [MUNINN, 2, 0],
    ]);
  });

  it('names a common fit only when three losses by two pilots are alike', () => {
    const fitOf = (...losses: LossRow[]) => report([], losses).ships[0][3];
    expect(fitOf(loss(1, SABRE, 1), loss(2, SABRE, 2))).toBeNull();
    expect(fitOf(loss(1, SABRE, 1), loss(2, SABRE, 1), loss(3, SABRE, 1))).toBeNull();
    const mixed = Array.from({ length: 20 }, (_, i) =>
      loss(i + 1, SABRE, i, i < 3 ? FIT : [11, 100 + i])
    );
    expect(fitOf(...mixed)).toBeNull();
    expect(
      fitOf(
        loss(1, SABRE, 1),
        loss(2, SABRE, 2),
        loss(3, SABRE, 1, [...FIT, 11, 950]),
        loss(4, SABRE, 3, [11, 5, 12, 6, 13, 7, 14, 8])
      )
    ).toEqual([3, 3, 4]);
  });

  it('keeps the most used ships and busiest systems, and files hours from Sunday', () => {
    const many = Array.from({ length: 12 }, (_, i) => kill(100 + i, 1, [100 + i, 1], 587, 50 + i));
    const { ships, systems, hours } = report([...many, kill(1, 1, [111, 1], 587, 60)], []);
    expect(ships).toHaveLength(REPORT_SHIPS);
    expect(ships[0].slice(0, 2)).toEqual([111, 2]);
    expect(systems).toHaveLength(5);
    expect(systems[0]).toEqual([60, 2]);
    const tuesdayMidnight = 2 * 24;
    expect(hours[tuesdayMidnight]).toBe(13);
    expect(hours).toHaveLength(168);
  });

  it('counts kills of each corporation and alliance, with the latest day, without pods', () => {
    const against = (row: KillRow, corporation: number, alliance: number): KillRow =>
      row.with(4, corporation).with(5, alliance) as KillRow;
    const { victims } = report(
      [
        against(kill(1, 1, []), 98000001, 99000001),
        against(kill(2, 5, []), 98000001, 0),
        against(kill(3, 1, [], POD), 98000001, 0),
        against(kill(4, 1, []), 1000002, 0),
      ],
      []
    );
    const lastDay = (END - DAY) / DAY;
    expect(victims).toEqual([98000001, 2, lastDay, 99000001, 1, lastDay]);
  });
});
