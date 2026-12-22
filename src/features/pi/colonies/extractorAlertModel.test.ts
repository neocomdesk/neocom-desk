import { describe, it, expect } from 'vitest';
import type { CharacterPlanetDetail } from '@/esi/endpoints';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '@/features/notifications/preferencesStore';
import { charactersWithRunningExtractor, extractorAlertOn } from './extractorAlertModel';

const NOW = Date.parse('2026-12-22T00:00:00Z');

function detail(...expiries: string[]): CharacterPlanetDetail {
  return {
    links: [],
    routes: [],
    pins: expiries.map((expiry_time, i) => ({
      pin_id: i + 1,
      type_id: 1,
      latitude: 0,
      longitude: 0,
      expiry_time,
      extractor_details: { heads: [], product_type_id: 2 },
    })),
  };
}

describe('charactersWithRunningExtractor', () => {
  it('counts a colony with one stopped and one running extractor', () => {
    expect(
      charactersWithRunningExtractor(
        [{ characterId: 7, detail: detail('2026-12-21T00:00:00Z', '2026-12-23T00:00:00Z') }],
        NOW
      )
    ).toEqual([7]);
  });

  it('ignores stopped extractors and colonies not read yet', () => {
    expect(
      charactersWithRunningExtractor(
        [
          { characterId: 7, detail: detail('2026-12-21T00:00:00Z') },
          { characterId: 8, detail: null },
        ],
        NOW
      )
    ).toEqual([]);
  });

  it('lists a character once', () => {
    const running = detail('2026-12-23T00:00:00Z');
    expect(
      charactersWithRunningExtractor(
        [
          { characterId: 7, detail: running },
          { characterId: 7, detail: running },
        ],
        NOW
      )
    ).toEqual([7]);
  });
});

describe('extractorAlertOn', () => {
  const base = DEFAULT_NOTIFICATION_PREFERENCES;
  const off = { planetaryExtractorExpiring: { browser: false } };

  it('is on by default', () => {
    expect(extractorAlertOn(base, [7])).toBe(true);
  });

  it('is off without a running extractor', () => {
    expect(extractorAlertOn(base, [])).toBe(false);
  });

  it.each([
    ['all notifications', { masterEnabled: false }],
    ['device pop-ups', { browserEnabled: false }],
    ['closed-app timers', { pathsOff: ['timed' as const] }],
  ])('is off when the player turned off %s', (_, change) => {
    expect(extractorAlertOn({ ...base, ...change }, [7])).toBe(false);
  });

  it('is off only when every running character turned the alert off', () => {
    const prefs = { ...base, perCharacter: { 7: off } };
    expect(extractorAlertOn(prefs, [7])).toBe(false);
    expect(extractorAlertOn(prefs, [7, 8])).toBe(true);
  });
});
