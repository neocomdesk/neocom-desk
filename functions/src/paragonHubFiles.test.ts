import { describe, expect, it } from 'vitest';
import {
  packDesign,
  parseParagonIndex,
  parseParagonShip,
  type PackedDesign,
  type ParagonShipFile,
} from './paragonHubFiles.js';

const NOW = Date.UTC(2026, 11, 30, 12);
const ID = 'ab'.repeat(32);

const pattern = {
  id: 1326,
  configuration: {
    projection: { slot1: true, slot2: true, slot3: false, slot4: true },
    transform: {
      position: { x: -0.8467927, y: 195.6295, z: -34.51931 },
      rotation: { x: 0, y: 0, z: 0.7070999, w: -0.7070986 },
      scaling: { x: 73.21942, y: 73.21942, z: 73.21942 },
    },
    mirrored: true,
  },
};
const layout = {
  slots: [
    { id: 3, configuration: { nanocoating: { id: 2142 } } },
    { id: 5, configuration: { pattern } },
    { id: 6, configuration: { nanocoating: { id: 2125 } } },
  ],
  pattern_blend_mode: 'normal',
};
const esiDesign = (over: Record<string, unknown> = {}) => ({
  id: ID,
  name: 'Blood Wraith',
  line: 'Drifter Series',
  creator_id: 9001,
  ship_type_id: 12019,
  tier: { level: 7 },
  layout,
  ...over,
});
const packed = packDesign(esiDesign()) as PackedDesign;
const listing = { plex: 250, expires: NOW + 1000, quantity: 2 };
const file = (design: Record<string, unknown> = {}, listings: unknown[] = [listing]) => ({
  designs: [{ id: ID, ...packed.look, ...design, listings }],
});

const MARKED = 'ကျော် שָּׁלוֹם Việt مُحَمَّد 1\ufe0f\u20e3'.normalize('NFC');

describe('packDesign', () => {
  it('packs a pattern into one flat row and a nanocoating into a pair', () => {
    expect(packed).toEqual({
      shipTypeId: 12019,
      look: {
        name: 'Blood Wraith',
        line: 'Drifter Series',
        tier: 7,
        creator: 9001,
        blend: 'normal',
        slots: [
          [3, 2142],
          [
            5, 1326, 0b1011, 1, -0.8467927, 195.6295, -34.51931, 0, 0, 0.7070999, -0.7070986,
            73.21942, 73.21942, 73.21942,
          ],
          [6, 2125],
        ],
      },
    });
  });

  it('keeps seven digits, which is all a 32-bit float holds', () => {
    const long = structuredClone(layout);
    (
      long.slots[1]?.configuration as { pattern: typeof pattern }
    ).pattern.configuration.transform.position.x = -0.8467926979064941;
    expect(packDesign(esiDesign({ layout: long }))?.look.slots[1]?.[4]).toBe(-0.8467927);
  });

  it.each([
    ['control characters', 'Blood\u0000\u001b Wraith\u0085', 'Blood Wraith'],
    ['bidi overrides', '\u202egnp.\u2066Blood\u200f', 'gnp.Blood'],
    ['line breaks', ' Blood\r\n\u2028Wraith ', 'Blood Wraith'],
    ['half a surrogate pair', 'Blood\ud83d', 'Blood'],
    ['nothing from other scripts', '血の亡霊 \u{1f480}', '血の亡霊 \u{1f480}'],
    ['no vowel sign or accent', MARKED, MARKED],
    ['stacked marks', 'Z\u0338\u0322\u031ba\u0336lgo', 'Z\u0338a\u0336lgo'],
    ['what is over 100 characters', '\u{1f480}'.repeat(101), '\u{1f480}'.repeat(100)],
  ])('strips %s from what a player wrote', (_, written, clean) => {
    expect(packDesign(esiDesign({ name: written, line: written }))?.look).toMatchObject({
      name: clean,
      line: clean,
    });
  });

  it.each(['\u202e \n', '\u200b\u3164\u2800\u0338'])(
    'leaves out a line with nothing readable in it (%j)',
    (unseen) => {
      const look = packDesign(esiDesign({ name: unseen, line: unseen }))?.look;
      expect(look?.name).toBe('');
      expect(look).not.toHaveProperty('line');
    }
  );

  it('leaves out a line ESI does not name', () => {
    expect(packDesign(esiDesign({ line: undefined }))?.look).not.toHaveProperty('line');
  });

  it.each([
    ['nothing', null],
    ['no hull', esiDesign({ ship_type_id: undefined })],
    ['no name', esiDesign({ name: 5 })],
    ['no layout', esiDesign({ layout: {} })],
    [
      'an unknown slot content',
      esiDesign({ layout: { ...layout, slots: [{ id: 1, configuration: { glitter: {} } }] } }),
    ],
    [
      'a pattern without a transform',
      esiDesign({
        layout: { ...layout, slots: [{ id: 5, configuration: { pattern: { id: 1 } } }] },
      }),
    ],
  ])('is null for %s', (_, body) => {
    expect(packDesign(body)).toBeNull();
  });
});

describe('parseParagonShip', () => {
  it('gives back the design in the shape ESI serves it', () => {
    const [design] = parseParagonShip(file(), 12019, NOW) ?? [];
    expect(design).toEqual({
      id: ID,
      name: 'Blood Wraith',
      line: 'Drifter Series',
      tier: 7,
      creatorId: 9001,
      design: { ship_type_id: 12019, layout },
      listings: [
        {
          price: { currency: 'plex', amount: 250 },
          expires: NOW + 1000,
          quantity: 2,
          sellerId: 9001,
        },
      ],
    });
  });

  it('cleans the names again, for a file published before a rule was added', () => {
    const [design] = parseParagonShip(
      file({ name: 'Z\u0338\u0322lgo', line: '\u200b' }),
      12019,
      NOW
    )!;
    expect(design).toMatchObject({ name: 'Z\u0338lgo', line: null });
  });

  it('reads an ISK price and a seller who is not the creator', () => {
    const isk = { isk: 5e8, expires: NOW + 1, quantity: 1, seller: 77 };
    const [design] = parseParagonShip(file({ line: undefined }, [isk]), 12019, NOW) ?? [];
    expect(design?.line).toBeNull();
    expect(design?.listings).toEqual([
      { price: { currency: 'isk', amount: 5e8 }, expires: NOW + 1, quantity: 1, sellerId: 77 },
    ]);
  });

  it('drops an expired listing, and a design with none left', () => {
    const old = { ...listing, expires: NOW };
    expect(parseParagonShip(file({}, [old, listing]), 12019, NOW)?.[0]?.listings).toHaveLength(1);
    expect(parseParagonShip(file({}, [old]), 12019, NOW)).toEqual([]);
  });

  it.each([
    ['a price in no known currency', {}, [{ ...listing, plex: undefined }]],
    ['two prices', {}, [{ ...listing, isk: 1 }]],
    ['a negative price', {}, [{ ...listing, plex: -1 }]],
    ['no quantity', {}, [{ ...listing, quantity: 0 }]],
    ['an id that is not a design id', { id: '../x' }, [listing]],
    ['a blend the viewer does not know', { blend: 'melt' }, [listing]],
    ['a short pattern row', { slots: [[5, 1326, 3]] }, [listing]],
    [
      'a number that is not finite',
      { slots: [[5, 1, 1, 0, null, ...Array(9).fill(1)]] },
      [listing],
    ],
    ['a coat in a pattern slot', { slots: [[5, 1326]] }, [listing]],
    [
      'the same slot twice',
      {
        slots: [
          [1, 1],
          [1, 2],
        ],
      },
      [listing],
    ],
    ['no creator', { creator: 'me' }, [listing]],
  ])('skips a design with %s and keeps the rest', (_, design, listings) => {
    const good = file().designs[0];
    const bad = file(design, listings).designs[0];
    const both = parseParagonShip({ designs: [bad, good] }, 12019, NOW);
    expect(both).toHaveLength(1);
  });

  it('is null when the file is not a ship file', () => {
    expect(parseParagonShip(null, 12019, NOW)).toBeNull();
    expect(parseParagonShip({ designs: {} } as unknown as ParagonShipFile, 12019, NOW)).toBeNull();
  });
});

describe('parseParagonIndex', () => {
  it('maps ship types to their design counts', () => {
    expect(parseParagonIndex({ updatedAt: NOW, ships: { '587': 3, '12019': 1 } })).toEqual({
      updatedAt: NOW,
      ships: new Map([
        [587, 3],
        [12019, 1],
      ]),
    });
  });

  it('skips entries that are not a type and a count', () => {
    const ships = { '587': 3, x: 2, '-1': 2, '588': 0, '589': '4' };
    expect([...(parseParagonIndex({ updatedAt: NOW, ships })?.ships ?? [])]).toEqual([[587, 3]]);
  });

  it('is null for a malformed index', () => {
    expect(parseParagonIndex(null)).toBeNull();
    expect(parseParagonIndex({ ships: {} })).toBeNull();
    expect(parseParagonIndex({ updatedAt: NOW, ships: [] })).toBeNull();
  });
});
