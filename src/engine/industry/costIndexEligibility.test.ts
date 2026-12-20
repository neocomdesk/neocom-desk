import { describe, expect, it } from 'vitest';
import { cheaperSystemSite, costIndexEligibility } from './costIndexEligibility';

describe('costIndexEligibility', () => {
  it('lets manufacturing run only where an NPC industry station is', () => {
    const eligible = costIndexEligibility('manufacturing', new Set([1]));
    expect(eligible(1, 0.9)).toBe(true);
    expect(eligible(2, 0.9)).toBe(false);
  });

  it('also accepts a system where the pilot builds in a structure', () => {
    const eligible = costIndexEligibility('manufacturing', new Set([1]), new Set([1, 2]));
    expect([1, 2, 3].map((id) => eligible(id, 0.9))).toEqual([true, true, false]);
  });

  it('treats every system as able to manufacture when the station list is unknown', () => {
    expect(costIndexEligibility('manufacturing', null)(2, 0.9)).toBe(true);
  });

  it('lets reactions run anywhere but highsec, whatever the station list says', () => {
    const eligible = costIndexEligibility('reaction', new Set());
    expect(eligible(1, 0.5)).toBe(false);
    expect(eligible(1, 0.4)).toBe(true);
    expect(eligible(1, -0.3)).toBe(true);
    expect(eligible(1, undefined)).toBe(true);
  });
});

describe('cheaperSystemSite', () => {
  const structures = new Map([
    [1, 'Forge'],
    [2, 'Works'],
  ]);

  it('lets the NPC station win a system that also has a pilot structure', () => {
    expect(cheaperSystemSite(1, new Set([1]), structures)).toEqual({
      npcStation: true,
      structure: null,
    });
    expect(cheaperSystemSite(2, new Set([1]), structures)).toEqual({
      npcStation: false,
      structure: 'Works',
    });
  });
});
