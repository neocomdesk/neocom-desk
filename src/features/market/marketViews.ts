import { MARKET_TABS } from '@/app/pageTabs';

export type MarketView = (typeof MARKET_TABS.tabs)[number]['id'];

export interface MarketGroup {
  readonly id: 'browse' | 'trading' | 'find' | 'appraisal';
  readonly labelKey: string;
  readonly phoneLabelKey: string;
  readonly views: readonly [MarketView, ...MarketView[]];
}

export const MARKET_GROUPS: readonly MarketGroup[] = [
  {
    id: 'browse',
    labelKey: 'market.groups.browse',
    phoneLabelKey: 'market.groups.browseShort',
    views: ['browser'],
  },
  {
    id: 'trading',
    labelKey: 'market.groups.trading',
    phoneLabelKey: 'market.groups.tradingShort',
    views: ['orders', 'history', 'stock'],
  },
  {
    id: 'find',
    labelKey: 'market.groups.find',
    phoneLabelKey: 'market.groups.findShort',
    views: ['station-trading', 'hauling'],
  },
  {
    id: 'appraisal',
    labelKey: 'market.sections.appraisal',
    phoneLabelKey: 'market.groups.appraisalShort',
    views: ['appraisal'],
  },
];

export const MARKET_VIEW_LABEL_KEYS: Partial<Record<MarketView, string>> = {
  orders: 'market.groups.views.orders',
  history: 'market.sections.history',
  stock: 'market.sections.stock',
  'station-trading': 'market.groups.views.station',
  hauling: 'market.sections.hauling',
};

export function marketGroupOf(view: MarketView): MarketGroup {
  return MARKET_GROUPS.find((group) => group.views.includes(view)) ?? MARKET_GROUPS[0];
}
