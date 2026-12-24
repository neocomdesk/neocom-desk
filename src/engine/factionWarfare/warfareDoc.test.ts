import { describe, expect, it } from 'vitest';
import { insurgencyRace, parseWarfareDoc } from './warfareDoc';

const system = (id: number, corruptionPercent: number, suppressionPercent: number) => ({
  id,
  corruption: 1,
  corruptionPercent,
  suppression: 1,
  suppressionPercent,
});
const insurgency = {
  pirateFactionId: 500010,
  baseSystemId: 1,
  corruptionNeeded: 12,
  suppressionNeeded: 5,
  systems: [system(1, 100, 0), system(2, 99.9, 100)],
};

describe('parseWarfareDoc', () => {
  it('reads the published document', () => {
    const doc = parseWarfareDoc({
      updatedAt: 5,
      changes: { 1: -3.3, 2: 'captured', 3: 'odd' },
      days: [{ date: '2026-12-24', held: { 500001: 63 } }, { date: 4 }],
      insurgencies: { updatedAt: 4, active: [insurgency] },
    })!;
    expect(doc.changes).toEqual(
      new Map<number, number | 'captured'>([
        [1, -3.3],
        [2, 'captured'],
      ])
    );
    expect(doc.days).toEqual([{ date: '2026-12-24', held: new Map([[500001, 63]]) }]);
    expect(doc.insurgencies?.active[0].systems).toHaveLength(2);
  });
  it('keeps unknown apart from none', () => {
    expect(parseWarfareDoc({ updatedAt: 5 })).toMatchObject({ changes: null, insurgencies: null });
    expect(parseWarfareDoc({ updatedAt: 5, insurgencies: { updatedAt: 5, active: [] } })).toEqual({
      updatedAt: 5,
      changes: null,
      days: [],
      insurgencies: { updatedAt: 5, active: [] },
    });
    expect(parseWarfareDoc('nope')).toBeNull();
  });
  it('reads a malformed insurgency as unknown, never as none', () => {
    const active = [{ ...insurgency, systems: [{ id: 3 }] }];
    expect(
      parseWarfareDoc({ updatedAt: 5, insurgencies: { updatedAt: 5, active } })?.insurgencies
    ).toBeNull();
  });
});

describe('insurgencyRace', () => {
  it('counts only fully corrupted and fully suppressed systems', () => {
    const doc = parseWarfareDoc({
      updatedAt: 5,
      insurgencies: { updatedAt: 5, active: [insurgency] },
    })!;
    expect(insurgencyRace(doc.insurgencies!.active[0])).toEqual({ corrupted: 1, suppressed: 1 });
  });
});
