import { describe, expect, it } from 'vitest';
import {
  SYNC_GROUPS,
  collectionsOff,
  groupChoice,
  mergeSyncChoices,
  parseSyncChoice,
  sameSyncChoice,
} from './syncChoice';
import { REMOTE_COLLECTION_NAMES } from './syncedCollections';

describe('sync choice', () => {
  it('has one group per What We Store line', () => {
    expect(SYNC_GROUPS).toHaveLength(12);
  });

  it('turns off every collection of a group together', () => {
    expect([...collectionsOff({ miningTax: { off: true, at: 1 } })].sort()).toEqual([
      'miningTaxAssignments',
      'miningTaxPaymentLinks',
      'miningTaxRecordChanges',
      'payees',
    ]);
  });

  it('covers every collection when all sync is off', () => {
    expect([...collectionsOff({ all: { off: true, at: 1 } })].sort()).toEqual(
      [...REMOTE_COLLECTION_NAMES].sort()
    );
  });

  it('keeps a group off after all sync is turned on again', () => {
    const choice = { all: { off: false, at: 5 }, fittings: { off: true, at: 2 } };
    expect(groupChoice(choice, 'fittings')).toEqual({ off: true, at: 5 });
    expect(groupChoice(choice, 'skillPlans')).toEqual({ off: false, at: 5 });
  });

  it('merges per group, newest choice first', () => {
    const merged = mergeSyncChoices(
      { fittings: { off: true, at: 4 }, settings: { off: true, at: 1 } },
      { fittings: { off: false, at: 3 }, settings: { off: false, at: 2 } }
    );
    expect(merged).toEqual({ fittings: { off: true, at: 4 }, settings: { off: false, at: 2 } });
  });

  it('reads a choice nobody made the same as an empty one', () => {
    expect(sameSyncChoice({}, { all: { off: false, at: 0 } })).toBe(true);
    expect(sameSyncChoice({}, { all: { off: false, at: 1 } })).toBe(false);
  });

  it('drops malformed entries', () => {
    expect(parseSyncChoice({ all: { off: 'yes', at: 1 }, fittings: { off: true, at: 1 } })).toEqual(
      { fittings: { off: true, at: 1 } }
    );
    expect(parseSyncChoice('off')).toEqual({});
  });
});
