import { describe, expect, it } from 'vitest';
import { MARKET_TABS } from '@/app/pageTabs';
import { MARKET_GROUPS, MARKET_VIEW_LABEL_KEYS, marketGroupOf } from './marketViews';

describe('Market tabs', () => {
  it('puts every Market view under exactly one of the four tabs, in route order', () => {
    expect(MARKET_GROUPS.map((group) => group.id)).toEqual([
      'browse',
      'trading',
      'find',
      'appraisal',
    ]);
    expect(MARKET_GROUPS.flatMap((group) => group.views)).toEqual(
      MARKET_TABS.tabs.map((tab) => tab.id)
    );
  });

  it('names every view that has a switch', () => {
    for (const group of MARKET_GROUPS.filter((g) => g.views.length > 1)) {
      for (const view of group.views) expect(MARKET_VIEW_LABEL_KEYS[view]).toBeDefined();
    }
  });

  it('finds the tab a view sits under', () => {
    expect(marketGroupOf('stock').id).toBe('trading');
    expect(marketGroupOf('hauling').id).toBe('find');
  });
});
