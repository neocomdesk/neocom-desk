import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { useIsBelowDesktop } from '@/lib/useIsBelowDesktop';
import { BuildPlanAutoBuildControl } from './BuildPlanAutoBuildControl';
import { MaterialsPhoneSort } from './MaterialsPhoneSort';
import type { PhoneSort } from './phoneSort';
import { useMaterialsLayout } from './materialsLayout';
import { OwnedStockOptions, type OwnedStockOptionsProps } from './OwnedStockOptions';
import { useBuildStrategyLabels } from './useBuildStrategyLabels';

export function PlanMaterialsOptions({
  autoBuild,
  owned,
  phoneSort,
  onPhoneSort,
}: {
  autoBuild: ComponentProps<typeof BuildPlanAutoBuildControl>;
  owned: OwnedStockOptionsProps;
  phoneSort: PhoneSort;
  onPhoneSort: (sort: PhoneSort) => void;
}) {
  const { t } = useTranslation();
  const asRows = useIsBelowDesktop();
  const layout = useMaterialsLayout((state) => state.value);
  const strategyLabels = useBuildStrategyLabels();
  const { strategy, scope } = autoBuild;
  const places = t(
    owned.scope?.mode === 'selected'
      ? 'industry.ownedStockScopeSelected'
      : 'industry.ownedStockScopeEverywhere'
  );
  const summary = [
    strategy === 'custom' ? t('industry.buildStrategyCustom') : strategyLabels[strategy],
    t(
      scope.includes('reaction')
        ? 'industry.craftScopeReactionsIncluded'
        : 'industry.craftScopeReactionsExcluded'
    ),
    t('industry.materialsOptions.assets', {
      scope: owned.includeCorpAssets
        ? t('industry.ownedControl.withCorp', { scope: places })
        : places,
    }),
  ].join(' · ');
  return (
    <MaterialsOptionsPopover summary={summary}>
      {asRows && layout === 'sections' && (
        <MaterialsPhoneSort value={phoneSort} onChange={onPhoneSort} />
      )}
      <BuildPlanAutoBuildControl {...autoBuild} />
      <div className="space-y-3 border-t border-line pt-3">
        <OwnedStockOptions {...owned} />
      </div>
    </MaterialsOptionsPopover>
  );
}

export function MaterialsOptionsPopover({
  summary,
  children,
}: {
  summary: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const asRows = useIsBelowDesktop();
  return (
    <span className="ml-auto flex min-w-0 items-center gap-3">
      <span className="min-w-0 truncate text-[0.6875rem] text-text-dim max-lg:hidden">
        {summary}
      </span>
      <Popover>
        <PopoverTrigger asChild>
          {asRows ? (
            <IconButton
              size="sm"
              aria-haspopup="dialog"
              icon={<Icon.OptimizeRemaps />}
              label={t('industry.materialsOptions.title')}
            />
          ) : (
            <Button size="sm" aria-haspopup="dialog">
              <Icon.OptimizeRemaps size={Icon.ICON_SIZE.sm} aria-hidden="true" />
              {t('industry.materialsOptions.button')}
            </Button>
          )}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label={t('industry.materialsOptions.title')}
          className="max-h-[var(--radix-popover-content-available-height)] w-80 space-y-3 overflow-y-auto p-3"
        >
          {children}
        </PopoverContent>
      </Popover>
    </span>
  );
}
