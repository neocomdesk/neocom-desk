import { isFiniteNumber, isId, isPlainRecord } from './guards.js';
import { isSkinrId, readPrice, type PackedPrice } from './paragonHubFiles.js';

export interface StoredListing {
  skinrId: string;
  seller: number;
  created: number;
  expires: number;
  quantity: number;
  price: PackedPrice;
}

const timeOf = (value: unknown): number => (typeof value === 'string' ? Date.parse(value) : NaN);

function readListing(entry: Record<string, unknown>): StoredListing | null {
  const { skinr_id: skinrId, seller_id: seller, quantity } = entry;
  const created = timeOf(entry.created);
  const expires = timeOf(entry.expires);
  const price = isPlainRecord(entry.price) ? readPrice(entry.price) : null;
  if (!isSkinrId(skinrId) || !isId(seller) || !isFiniteNumber(quantity) || price === null) {
    return null;
  }
  if (Number.isNaN(created) || Number.isNaN(expires)) return null;
  return { skinrId, seller, created, expires, quantity, price };
}

export function applyPage(listings: Map<string, StoredListing>, page: readonly unknown[]): number {
  let unreadable = 0;
  for (const entry of page) {
    if (!isPlainRecord(entry) || typeof entry.id !== 'string') {
      unreadable += 1;
      continue;
    }
    listings.delete(entry.id);
    if (entry.state !== 'listed') continue;
    const listing = readListing(entry);
    if (listing === null) unreadable += 1;
    else listings.set(entry.id, listing);
  }
  return unreadable;
}

export function liveListings(
  listings: ReadonlyMap<string, StoredListing>,
  now: number
): Map<string, StoredListing> {
  return new Map([...listings].filter(([, l]) => l.expires > now && l.quantity > 0));
}
