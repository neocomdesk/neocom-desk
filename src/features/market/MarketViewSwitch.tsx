import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@/components/ui';
import { MARKET_VIEW_LABEL_KEYS, marketGroupOf, type MarketView } from './marketViews';

export function useMarketViewSwitch(view: MarketView, changeView: (next: MarketView) => void) {
  const { t } = useTranslation();
  const group = marketGroupOf(view);
  const refocus = useRef(false);
  const focusSwitched = useCallback((node: HTMLDivElement | null) => {
    if (!node || !refocus.current) return;
    refocus.current = false;
    node.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, []);
  if (group.views.length < 2) return null;
  return (
    <div ref={focusSwitched} className="contents">
      <SegmentedControl
        label={t(group.labelKey)}
        size={group.id === 'trading' ? 'md' : 'sm'}
        uppercase={false}
        options={group.views.map((option) => ({
          value: option,
          label: t(MARKET_VIEW_LABEL_KEYS[option]!),
        }))}
        value={view}
        onChange={(next) => {
          refocus.current = group.id === 'find';
          changeView(next);
        }}
      />
    </div>
  );
}
