import { describe, expect, it } from 'vitest';
import { fleetOpPostedChoice } from './fleetOpPostedPrefs';
import { DEFAULT_NOTIFICATION_PREFERENCES } from './preferencesStore';

const read = (fleetOpPosted: unknown) =>
  fleetOpPostedChoice({ ...DEFAULT_NOTIFICATION_PREFERENCES, fleetOpPosted });
const defaults = read(undefined);

describe('fleetOpPostedChoice', () => {
  it('drops an audience or type this version does not know, and keeps the rest', () => {
    expect(
      read({ audiences: ['corp', 'coalition'], types: ['mining', 'salvage'], flyableOnly: false })
    ).toEqual({ audiences: ['corp'], types: ['mining'], flyableOnly: false });
  });

  it('uses the default for a list with nothing it knows, but keeps an empty one empty', () => {
    const choice = read({ audiences: ['coalition'], types: [], flyableOnly: true });
    expect(choice.audiences).toEqual(defaults.audiences);
    expect(choice.types).toEqual([]);
  });

  it('falls back to the default for anything unreadable', () => {
    for (const raw of [null, 'x', {}, { audiences: 'corp', types: [], flyableOnly: true }]) {
      expect(read(raw)).toEqual(defaults);
    }
  });
});
