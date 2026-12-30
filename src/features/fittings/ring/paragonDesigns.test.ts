import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { ParagonDesign } from '../paragonHub';
import {
  bestListing,
  designProblem,
  designSwatch,
  designsOnSale,
  endsSoon,
  matchingDesigns,
  sortedDesigns,
} from './paragonDesigns';

const NOW = Date.UTC(2026, 11, 30);
type Listing = ParagonDesign['listings'][number];
const plex = (amount: number, over: Partial<Listing> = {}): Listing => ({
  price: { currency: 'plex', amount },
  expires: NOW + 30 * DAY_MS,
  quantity: 1,
  sellerId: 1,
  ...over,
});
const isk = (amount: number): Listing => plex(0, { price: { currency: 'isk', amount } });
type Slots = ParagonDesign['design']['layout']['slots'];
const coat = (slot: number, id: number): Slots[number] => ({
  id: slot,
  configuration: { nanocoating: { id } },
});
const patternAt = (slot: number) =>
  ({ id: slot, configuration: { pattern: { id: 9 } } }) as unknown as Slots[number];
const design = (name: string, listings: Listing[], slots: Slots = []): ParagonDesign => ({
  id: name,
  name,
  line: null,
  tier: 1,
  creatorId: 1,
  design: { ship_type_id: 587, layout: { slots, pattern_blend_mode: 'normal' } },
  listings,
});

describe('bestListing', () => {
  it('is the cheapest, with PLEX valued at its ISK price', () => {
    const listings = [plex(100), isk(400e6), plex(90)];
    expect(bestListing(design('A', listings), 5e6)).toBe(listings[1]);
    expect(bestListing(design('A', listings), 4e6)).toBe(listings[2]);
  });

  it('is the cheapest in PLEX while the price of PLEX is unknown', () => {
    const listings = [isk(1), plex(100), plex(90)];
    expect(bestListing(design('A', listings), null)).toBe(listings[2]);
  });
});

describe('sortedDesigns', () => {
  const designs = [design('A', [isk(400e6)]), design('B', [plex(100)]), design('C', [plex(50)])];
  const names = (list: ParagonDesign[]) => list.map(({ name }) => name).join('');

  it("keeps the hub's order, newest first", () => {
    expect(names(sortedDesigns(designs, 'newest', 5e6))).toBe('ABC');
  });

  it('puts the cheapest first across PLEX and ISK', () => {
    expect(names(sortedDesigns(designs, 'cheapest', 5e6))).toBe('CAB');
    expect(names(sortedDesigns(designs, 'cheapest', null))).toBe('CBA');
  });
});

describe('matchingDesigns', () => {
  it('finds a design by its name or its line, whatever the case', () => {
    const designs = [design('Dirty Tron', []), { ...design('Pink', []), line: 'IBRB Series' }];
    expect(matchingDesigns(designs, ' TRON ')).toEqual([designs[0]]);
    expect(matchingDesigns(designs, 'ibrb')).toEqual([designs[1]]);
    expect(matchingDesigns(designs, '')).toEqual(designs);
  });
});

describe('designsOnSale', () => {
  it('drops a listing that has ended, and a design with none left', () => {
    const [gone, live] = [plex(1, { expires: NOW }), plex(2)];
    const designs = [design('A', [gone, live]), design('B', [gone]), design('C', [live])];
    const left = designsOnSale(designs, NOW);
    expect(left.map(({ name, listings }) => [name, listings])).toEqual([
      ['A', [live]],
      ['C', [live]],
    ]);
  });
});

describe('endsSoon', () => {
  it('is the last three days only', () => {
    expect(endsSoon(plex(1, { expires: NOW + 3 * DAY_MS - HOUR_MS }), NOW)).toBe(true);
    expect(endsSoon(plex(1, { expires: NOW + 4 * DAY_MS }), NOW)).toBe(false);
  });
});

describe('designSwatch', () => {
  const colors = { 1: '#111111', 2: '#222222', 3: '#333333' };
  const swatch = (slots: Slots, hull?: string) =>
    designSwatch(design('A', [], slots), colors, hull);

  it('gives each coat a band by how much of the hull it covers, the main coat first', () => {
    const slots = [coat(1, 1), coat(2, 2), patternAt(5), coat(6, 3)];
    expect(swatch(slots, '#aaaaaa')).toBe(
      'linear-gradient(135deg, #111111 0% 51%, #333333 51% 78%, #222222 78% 100%)'
    );
  });

  it('leaves out the material of a pattern the design does not have', () => {
    expect(swatch([coat(1, 1), coat(6, 3)])).toBe('linear-gradient(135deg, #111111 0% 100%)');
  });

  it("is the ship's own colour where the design leaves its main paint, and skips a material it has no colour for", () => {
    expect(swatch([coat(2, 77), patternAt(5), coat(6, 3)], '#aaaaaa')).toBe(
      'linear-gradient(135deg, #aaaaaa 0% 66%, #333333 66% 100%)'
    );
  });

  it('is a neutral colour there for a ship whose own is not known', () => {
    expect(swatch([coat(2, 2)])).toBe(
      'linear-gradient(135deg, var(--color-line) 0% 70%, #222222 70% 100%)'
    );
  });

  it('joins neighbours of one colour into one band', () => {
    expect(swatch([coat(1, 1), coat(2, 1), coat(3, 2)])).toBe(
      'linear-gradient(135deg, #111111 0% 84%, #222222 84% 100%)'
    );
  });
});

describe('designProblem', () => {
  it.each([
    [null, null],
    [{ result: 'drawn' }, null],
    [
      { result: 'partial', missing: ['unknown-pattern'] },
      { text: 'partial', canRetry: false },
    ],
    [
      { result: 'partial', missing: ['unknown-material', 'mask-unavailable'] },
      { text: 'patternFailed', canRetry: true },
    ],
    [
      { result: 'refused', reason: 'unavailable' },
      { text: 'failed', canRetry: true },
    ],
    [
      { result: 'refused', reason: 'malformed' },
      { text: 'unreadable', canRetry: false },
    ],
    [
      { result: 'refused', reason: 'other-hull' },
      { text: 'unreadable', canRetry: false },
    ],
    [
      { result: 'refused', reason: 'hull-takes-no-design' },
      { text: 'noHull', canRetry: false },
    ],
    [
      { result: 'refused', reason: 'no-designs' },
      { text: 'noHull', canRetry: false },
    ],
    [
      { result: 'refused', reason: 'hull-unpainted' },
      { text: 'noHull', canRetry: false },
    ],
  ] as const)('reads %j as %j', (report, problem) => {
    expect(designProblem(report as Parameters<typeof designProblem>[0])).toEqual(problem);
  });
});
