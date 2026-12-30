import type { DesignRefusal, DesignReport } from '@neocomdesk/eve-ship-hologram';
import { sum } from '@/engine/math';
import { DAY_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import type { ParagonDesign } from '../paragonHub';

export type DesignOrder = 'newest' | 'cheapest';
export type DesignListing = ParagonDesign['listings'][number];

const ENDS_SOON_MS = 3 * DAY_MS;
const UNKNOWN_PAINT = 'var(--color-line)';
const MAIN_COAT = 1;
const BANDS = [
  { slot: MAIN_COAT, share: 38 },
  { slot: 6, share: 20, pattern: 5 },
  { slot: 2, share: 16 },
  { slot: 8, share: 10, pattern: 7 },
  { slot: 3, share: 10 },
  { slot: 4, share: 6 },
];

export const designName = (t: Translate, { name }: ParagonDesign): string =>
  name || t('fittings.ring.hub.unnamed');

export function designsOnSale(designs: readonly ParagonDesign[], now: number): ParagonDesign[] {
  return designs
    .map((design) => ({
      ...design,
      listings: design.listings.filter(({ expires }) => expires > now),
    }))
    .filter(({ listings }) => listings.length > 0);
}

function comparePrices(plexPrice: number | null) {
  return ({ price: a }: DesignListing, { price: b }: DesignListing) => {
    if (a.currency === b.currency) return a.amount - b.amount;
    const plexFirst = a.currency === 'plex';
    if (plexPrice === null) return plexFirst ? -1 : 1;
    return plexFirst ? a.amount * plexPrice - b.amount : a.amount - b.amount * plexPrice;
  };
}

export function bestListing(design: ParagonDesign, plexPrice: number | null): DesignListing {
  const compare = comparePrices(plexPrice);
  return design.listings.reduce((best, next) => (compare(next, best) < 0 ? next : best));
}

export function sortedDesigns(
  designs: readonly ParagonDesign[],
  order: DesignOrder,
  plexPrice: number | null
): ParagonDesign[] {
  if (order === 'newest') return [...designs];
  const compare = comparePrices(plexPrice);
  return designs.toSorted((a, b) => compare(bestListing(a, plexPrice), bestListing(b, plexPrice)));
}

export function matchingDesigns(designs: readonly ParagonDesign[], query: string): ParagonDesign[] {
  const needle = query.trim().toLocaleLowerCase();
  return designs.filter(({ name, line }) =>
    [name, line ?? ''].some((text) => text.toLocaleLowerCase().includes(needle))
  );
}

export function endsSoon({ expires }: DesignListing, now: number): boolean {
  return expires - now < ENDS_SOON_MS;
}

export function designSwatch(
  { design }: ParagonDesign,
  colors: Readonly<Record<string, string>>,
  hullColor: string = UNKNOWN_PAINT
): string {
  const { slots } = design.layout;
  const filled = new Set(slots.map(({ id }) => id));
  const coatOf = (slot: number) => {
    const found = slots.find(({ id }) => id === slot)?.configuration;
    return found && 'nanocoating' in found ? colors[found.nanocoating.id] : undefined;
  };
  const bands: { color: string; share: number }[] = [];
  for (const { slot, share, pattern } of BANDS) {
    if (pattern !== undefined && !filled.has(pattern)) continue;
    const color = coatOf(slot) ?? (slot === MAIN_COAT ? hullColor : undefined);
    const before = bands.at(-1);
    if (color === undefined) continue;
    if (before?.color === color) before.share += share;
    else bands.push({ color, share });
  }
  const total = sum(bands.map(({ share }) => share));
  let at = 0;
  const stops = bands.map(({ color, share }) => {
    const from = Math.round((at / total) * 100);
    at += share;
    return `${color} ${from}% ${Math.round((at / total) * 100)}%`;
  });
  return `linear-gradient(135deg, ${stops.join(', ')})`;
}

export interface DesignProblem {
  text: 'partial' | 'patternFailed' | 'failed' | 'unreadable' | 'noHull';
  canRetry: boolean;
}

const REFUSED: Record<DesignRefusal, DesignProblem> = {
  unavailable: { text: 'failed', canRetry: true },
  malformed: { text: 'unreadable', canRetry: false },
  'other-hull': { text: 'unreadable', canRetry: false },
  'hull-takes-no-design': { text: 'noHull', canRetry: false },
  'no-designs': { text: 'noHull', canRetry: false },
  'hull-unpainted': { text: 'noHull', canRetry: false },
};

export function designProblem(report: DesignReport | null): DesignProblem | null {
  if (report === null || report.result === 'drawn') return null;
  if (report.result === 'refused') return REFUSED[report.reason];
  return report.missing.includes('mask-unavailable')
    ? { text: 'patternFailed', canRetry: true }
    : { text: 'partial', canRetry: false };
}
