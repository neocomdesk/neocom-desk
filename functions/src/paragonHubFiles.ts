import { isFiniteNumber, isId, isIntIn, isPlainRecord } from './guards.js';

export const PARAGON_HUB_PREFIX = 'paragon-hub/';
export const PARAGON_INDEX_KEY = `${PARAGON_HUB_PREFIX}index.json`;
export const paragonShipKey = (typeId: number): string =>
  `${PARAGON_HUB_PREFIX}ships/${typeId}.json`;

const BLENDS = ['normal', 'subtract', 'exclusion', 'nested', 'nested_inverted'] as const;
const PATTERN_SLOTS: readonly number[] = [5, 7];
const COAT_SLOTS: readonly number[] = [1, 2, 3, 4, 6, 8];
const AREAS = ['slot1', 'slot2', 'slot3', 'slot4'] as const;
const XYZ = ['x', 'y', 'z'] as const;
const XYZW = [...XYZ, 'w'] as const;
const PATTERN_ROW_LENGTH = 14;
const FLOAT32_DIGITS = 7;
const MAX_PLAYER_TEXT = 100;
const UNSAFE_CHARACTERS = /[\p{Cc}\p{Cs}\p{Bidi_Control}]/gu;
const STACKED_MARKS =
  /(\p{M})(?:(?!\ufe0f|\u20e3|\p{Script_Extensions=Arabic})(?=\p{Script=Inherited})\p{M})+/gu;
const VISIBLE_CHARACTER = /[^\s\p{M}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;

export type PackedSlot = readonly number[];

export interface PackedLook {
  name: string;
  line?: string;
  tier: number;
  creator: number;
  blend: string;
  slots: PackedSlot[];
}

export interface PackedDesign {
  shipTypeId: number;
  look: PackedLook;
}

export type PackedPrice = { plex: number } | { isk: number };

export type PackedListing = PackedPrice & {
  expires: number;
  quantity: number;
  seller?: number;
};

export interface ParagonShipFile {
  designs: ({ id: string; listings: PackedListing[] } & PackedLook)[];
}

export interface ParagonIndexFile {
  updatedAt: number;
  ships: Record<string, number>;
}

interface Vector {
  x: number;
  y: number;
  z: number;
}

export interface SkinrPattern {
  id: number;
  configuration: {
    projection: Record<(typeof AREAS)[number], boolean>;
    transform: { position: Vector; rotation: Vector & { w: number }; scaling: Vector };
    mirrored: boolean;
  };
}

export interface SkinrSlot {
  id: number;
  configuration: { nanocoating: { id: number } } | { pattern: SkinrPattern };
}

export interface SkinrDesign {
  ship_type_id: number;
  layout: { slots: SkinrSlot[]; pattern_blend_mode: (typeof BLENDS)[number] };
}

export interface ParagonListing {
  price: { currency: 'plex' | 'isk'; amount: number };
  expires: number;
  quantity: number;
  sellerId: number;
}

export interface ParagonDesign {
  id: string;
  name: string;
  line: string | null;
  tier: number;
  creatorId: number;
  design: SkinrDesign;
  listings: ParagonListing[];
}

export interface ParagonIndex {
  updatedAt: number;
  ships: ReadonlyMap<number, number>;
}

export const isSkinrId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

const isPrice = (value: unknown): value is number => isFiniteNumber(value) && value >= 0;

export function readPrice(value: Record<string, unknown>): PackedPrice | null {
  const { plex, isk } = value;
  if (isPrice(plex) && isk === undefined) return { plex };
  if (isPrice(isk) && plex === undefined) return { isk };
  return null;
}

function playerText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value
    .replace(/\s+/g, ' ')
    .replace(UNSAFE_CHARACTERS, '')
    .normalize('NFC')
    .replace(STACKED_MARKS, '$1')
    .trim();
  if (!VISIBLE_CHARACTER.test(text)) return '';
  return [...text].slice(0, MAX_PLAYER_TEXT).join('');
}

function packVector(value: unknown, axes: readonly string[]): number[] | null {
  if (!isPlainRecord(value)) return null;
  const numbers = axes.map((axis) => value[axis]);
  return numbers.every(isFiniteNumber)
    ? numbers.map((n) => Number(n.toPrecision(FLOAT32_DIGITS)))
    : null;
}

function packPattern(slot: number, value: unknown): PackedSlot | null {
  if (!isPlainRecord(value) || !isId(value.id) || !isPlainRecord(value.configuration)) return null;
  const { projection, transform, mirrored } = value.configuration;
  if (!isPlainRecord(projection) || !isPlainRecord(transform)) return null;
  const position = packVector(transform.position, XYZ);
  const rotation = packVector(transform.rotation, XYZW);
  const scaling = packVector(transform.scaling, XYZ);
  if (!position || !rotation || !scaling) return null;
  const areas = AREAS.reduce((bits, area, i) => bits | (projection[area] === true ? 1 << i : 0), 0);
  return [slot, value.id, areas, mirrored === true ? 1 : 0, ...position, ...rotation, ...scaling];
}

function packSlot(value: unknown): PackedSlot | null {
  if (!isPlainRecord(value) || !isId(value.id) || !isPlainRecord(value.configuration)) return null;
  const { nanocoating, pattern } = value.configuration;
  if (isPlainRecord(nanocoating)) {
    return isId(nanocoating.id) ? [value.id, nanocoating.id] : null;
  }
  return packPattern(value.id, pattern);
}

export function packDesign(body: unknown): PackedDesign | null {
  if (!isPlainRecord(body) || !isPlainRecord(body.layout) || !isPlainRecord(body.tier)) return null;
  const { name, creator_id: creator, ship_type_id: shipTypeId } = body;
  const { slots, pattern_blend_mode: blend } = body.layout;
  const tier = body.tier.level;
  const line = playerText(body.line);
  if (typeof name !== 'string' || !isId(creator) || !isId(shipTypeId) || !isFiniteNumber(tier)) {
    return null;
  }
  if (!Array.isArray(slots) || typeof blend !== 'string') return null;
  const packed = slots.map(packSlot);
  if (!packed.every((slot) => slot !== null)) return null;
  return {
    shipTypeId,
    look: {
      name: playerText(name),
      ...(line === '' ? {} : { line }),
      tier,
      creator,
      blend,
      slots: packed,
    },
  };
}

function unpackSlot(row: unknown): SkinrSlot | null {
  if (!Array.isArray(row) || !row.every(isFiniteNumber)) return null;
  const [slot = 0, id = 0, areas, mirrored, ...at] = row;
  if (!isId(id)) return null;
  if (COAT_SLOTS.includes(slot)) {
    return row.length === 2 ? { id: slot, configuration: { nanocoating: { id } } } : null;
  }
  if (!PATTERN_SLOTS.includes(slot) || row.length !== PATTERN_ROW_LENGTH) return null;
  if (!isIntIn(areas, 0, 15) || !isIntIn(mirrored, 0, 1)) return null;
  const [px, py, pz, rx, ry, rz, rw, sx, sy, sz] = at as [
    ...[number, number, number],
    ...[number, number, number, number],
    ...[number, number, number],
  ];
  return {
    id: slot,
    configuration: {
      pattern: {
        id,
        configuration: {
          projection: {
            slot1: (areas & 1) !== 0,
            slot2: (areas & 2) !== 0,
            slot3: (areas & 4) !== 0,
            slot4: (areas & 8) !== 0,
          },
          transform: {
            position: { x: px, y: py, z: pz },
            rotation: { x: rx, y: ry, z: rz, w: rw },
            scaling: { x: sx, y: sy, z: sz },
          },
          mirrored: mirrored === 1,
        },
      },
    },
  };
}

function unpackListing(value: unknown, creatorId: number, now: number): ParagonListing | null {
  if (!isPlainRecord(value)) return null;
  const price = readPrice(value);
  const { expires, quantity, seller = creatorId } = value;
  if (!price || !isFiniteNumber(expires) || expires <= now || !isId(quantity) || !isId(seller)) {
    return null;
  }
  return {
    price:
      'plex' in price
        ? { currency: 'plex', amount: price.plex }
        : { currency: 'isk', amount: price.isk },
    expires,
    quantity,
    sellerId: seller,
  };
}

function unpackDesign(value: unknown, shipTypeId: number, now: number): ParagonDesign | null {
  if (!isPlainRecord(value) || !isSkinrId(value.id) || typeof value.name !== 'string') return null;
  const { id, name, line, tier, creator } = value;
  const blend = BLENDS.find((known) => known === value.blend);
  if (!isFiniteNumber(tier) || !isId(creator) || blend === undefined) return null;
  if (!Array.isArray(value.slots) || !Array.isArray(value.listings)) return null;
  const slots = value.slots.map(unpackSlot).filter((slot) => slot !== null);
  if (slots.length !== value.slots.length) return null;
  if (new Set(slots.map((slot) => slot.id)).size !== slots.length) return null;
  const listings = value.listings
    .map((listing) => unpackListing(listing, creator, now))
    .filter((listing) => listing !== null);
  if (listings.length === 0) return null;
  return {
    id,
    name: playerText(name),
    line: playerText(line) || null,
    tier,
    creatorId: creator,
    design: { ship_type_id: shipTypeId, layout: { slots, pattern_blend_mode: blend } },
    listings,
  };
}

export function parseParagonShip(
  body: unknown,
  shipTypeId: number,
  now: number
): ParagonDesign[] | null {
  if (!isPlainRecord(body) || !Array.isArray(body.designs)) return null;
  return body.designs
    .map((design) => unpackDesign(design, shipTypeId, now))
    .filter((design) => design !== null);
}

export function parseParagonIndex(body: unknown): ParagonIndex | null {
  if (!isPlainRecord(body) || !isFiniteNumber(body.updatedAt) || !isPlainRecord(body.ships)) {
    return null;
  }
  const ships = new Map<number, number>();
  for (const [key, count] of Object.entries(body.ships)) {
    if (isId(Number(key)) && isId(count)) ships.set(Number(key), count);
  }
  return { updatedAt: body.updatedAt, ships };
}
