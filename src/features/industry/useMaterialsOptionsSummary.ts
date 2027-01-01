import { useTranslation } from 'react-i18next';
import type { PlanBuildStrategy } from '@/db';
import type { MakeMethod } from '@/engine/industry/makeOrBuy';
import type { OwnedStockScope } from '@/engine/industry/types';
import { useBuildStrategyLabels } from './useBuildStrategyLabels';

export function useMaterialsOptionsSummary({
  strategy,
  craftScope,
  ownedScope,
  includeCorpAssets = false,
}: {
  strategy: PlanBuildStrategy;
  craftScope: readonly MakeMethod[];
  ownedScope: OwnedStockScope | undefined;
  includeCorpAssets?: boolean;
}): string {
  const { t } = useTranslation();
  const strategyLabels = useBuildStrategyLabels();
  const places = t(
    ownedScope?.mode === 'selected'
      ? 'industry.ownedStockScopeSelected'
      : 'industry.ownedStockScopeEverywhere'
  );
  return [
    strategy === 'custom' ? t('industry.buildStrategyCustom') : strategyLabels[strategy],
    t(
      craftScope.includes('reaction')
        ? 'industry.craftScopeReactionsIncluded'
        : 'industry.craftScopeReactionsExcluded'
    ),
    t('industry.materialsOptions.assets', {
      scope: includeCorpAssets ? t('industry.ownedControl.withCorp', { scope: places }) : places,
    }),
  ].join(' · ');
}
