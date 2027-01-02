import type { PriceZoneEnteredFire } from '@/engine/market/priceZones';
import { formatIsk } from '@/lib/isk';
import { type DomainCopy, type NoNames, fired } from './shared';

export const priceZoneCopy: DomainCopy<PriceZoneEnteredFire, NoNames> = {
  subjectOf: (fire) => fire.typeId,
  poll: (fire) => ({
    title: fired('priceZoneEntered', `${fire.zone}Title`, { item: fire.name }),
    body: fired('priceZoneEntered', `${fire.zone}Body`, {
      pct: Math.abs(fire.pct),
      price: formatIsk(fire.price, 2),
    }),
  }),
};
