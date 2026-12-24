import { Trans, useTranslation } from 'react-i18next';
import { inlineLinkClassName, popoverValueClassName } from '@/components/ui/controlStyles';
import { HubMenu } from '@/features/market/HubMenu';
import { withPercent } from '@/features/market/pagePricePercents';
import { DEFAULT_PRICE_PERCENT } from '@/features/market/pricePercent';
import { getTradeHub } from '@/market/hubs';
import { customsRatePercent } from '../customsRate';
import { useSellHub } from '../sellHub';
import { homeSystemId } from '../sellRoute';
import { useNearestHub } from '../useNearestHub';
import type { CustomsSummary } from './customsSummary';

function NearestHubNote({ colonySystemIds }: { colonySystemIds: readonly number[] }) {
  const { t } = useTranslation();
  const { hub } = useSellHub();
  const nearest = useNearestHub(homeSystemId(colonySystemIds), hub.id);
  const option = nearest && getTradeHub(nearest.hub);
  if (!nearest || !option) return null;
  return (
    <p className="text-xs text-text-dim">
      {t('piShared.priceLine.nearest', { hub: option.systemName, count: nearest.jumps })}
    </p>
  );
}

export function PriceLine({
  customs,
  colonySystemIds,
  onCustoms,
}: {
  customs: CustomsSummary;
  colonySystemIds: readonly number[];
  onCustoms?: () => void;
}) {
  const { t } = useTranslation();
  const { hub, buybackPct, hubPicked, hubSwitched } = useSellHub();
  const hubText = withPercent(t, hub.systemName, buybackPct ?? DEFAULT_PRICE_PERCENT);
  const key =
    customs.rate === null
      ? customs.assumed
        ? 'piShared.priceLine.mixedAssumed'
        : 'piShared.priceLine.mixed'
      : customs.assumed
        ? 'piShared.priceLine.rateAssumed'
        : 'piShared.priceLine.rate';
  return (
    <p className="text-xs text-text-dim" data-testid="pi-price-line">
      <Trans
        t={t}
        i18nKey={key}
        values={{ hub: hubText, percent: customsRatePercent(customs.rate ?? 0) }}
        components={{
          hub: (
            <HubMenu
              area="pi"
              side="sell"
              triggerClassName={popoverValueClassName}
              triggerLabel={t('pageHubs.fieldLabel', {
                hub: hubText,
                label: t('piPlan.strip.sellAt'),
              })}
              onPicked={(id, kind) => (kind === 'hub' ? hubPicked(id) : hubSwitched(id))}
              footer={<NearestHubNote colonySystemIds={colonySystemIds} />}
            >
              {hubText}
            </HubMenu>
          ),
          customs: onCustoms ? (
            <button
              type="button"
              aria-haspopup="dialog"
              className={inlineLinkClassName}
              onClick={onCustoms}
            />
          ) : (
            <span />
          ),
        }}
      />
    </p>
  );
}
