import { describe, expect, it } from 'vitest';
import { applyPage, liveListings, type StoredListing } from './paragonHubListings.js';

const NOW = Date.UTC(2026, 11, 30, 12);
const SKIN = 'ab'.repeat(32);

const esiListing = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  state: 'listed',
  seller_id: 7,
  skinr_id: SKIN,
  created: '2026-12-30T10:00:00Z',
  expires: '2027-03-30T10:00:00Z',
  quantity: 1,
  price: { plex: 250 },
  ...over,
});
const stored: StoredListing = {
  skinrId: SKIN,
  seller: 7,
  created: Date.UTC(2026, 11, 30, 10),
  expires: Date.UTC(2027, 2, 30, 10),
  quantity: 1,
  price: { plex: 250 },
};

describe('applyPage', () => {
  it('adds a listing, and replaces it when it changes', () => {
    const listings = new Map<string, StoredListing>();
    expect(applyPage(listings, [esiListing()])).toBe(0);
    expect(listings.get('l1')).toEqual(stored);
    applyPage(listings, [esiListing({ quantity: 4, price: { isk: 5e8 } })]);
    expect(listings.get('l1')).toEqual({ ...stored, quantity: 4, price: { isk: 5e8 } });
  });

  it.each(['sold_out', 'expired', 'removed', 'a state CCP adds later'])(
    'takes a listing down once it is %s',
    (state) => {
      const listings = new Map([['l1', stored]]);
      expect(applyPage(listings, [esiListing({ state })])).toBe(0);
      expect(listings.size).toBe(0);
    }
  );

  it.each([
    { price: { gold: 1 } },
    { price: null },
    { skinr_id: '../../x' },
    { expires: 'soon' },
    { quantity: 'many' },
    { seller_id: null },
  ])('counts a listing it cannot read and drops the old copy (%o)', (over) => {
    const listings = new Map([['l1', stored]]);
    expect(applyPage(listings, [esiListing(over)])).toBe(1);
    expect(listings.size).toBe(0);
  });

  it('counts an entry with no id', () => {
    expect(applyPage(new Map(), [null, esiListing({ id: 5 })])).toBe(2);
  });
});

describe('liveListings', () => {
  it('drops what has expired or has nothing left', () => {
    const all = new Map([
      ['a', stored],
      ['b', { ...stored, expires: NOW }],
      ['c', { ...stored, quantity: 0 }],
    ]);
    expect([...liveListings(all, NOW).keys()]).toEqual(['a']);
  });
});
