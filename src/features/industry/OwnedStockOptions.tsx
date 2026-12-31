import { useTranslation } from 'react-i18next';
import { useVisitorMode } from '@/app/visitorMode';
import { VisitorSignInCard } from '@/app/VisitorSignInCard';
import { Button, FilterChip } from '@/components/ui';
import type { DetectedOwnedStockMap, OwnedStockScope } from '@/engine/industry/ownedStock';
import { OwnedStockScopeControl } from './OwnedStockScopeControl';
import type { OwnedStockDetection } from './ownedStockDetection';

export interface OwnedStockOptionsProps {
  includesJobs?: boolean;
  scope: OwnedStockScope | undefined;
  includeCorpAssets: boolean;
  countOwnedOre?: boolean;
  corpAvailable: boolean;
  detectedStock: DetectedOwnedStockMap;
  detection: OwnedStockDetection;
  onScopeChange: (scope: OwnedStockScope | undefined) => void;
  onIncludeCorpAssetsChange: (include: boolean) => void;
  onCountOwnedOreChange?: (count: boolean) => void;
  onFillAll: () => void;
  onClearAll: () => void;
}

export function OwnedStockOptions({
  includesJobs = false,
  scope,
  includeCorpAssets,
  countOwnedOre = false,
  corpAvailable,
  detectedStock,
  detection,
  onScopeChange,
  onIncludeCorpAssetsChange,
  onCountOwnedOreChange,
  onFillAll,
  onClearAll,
}: OwnedStockOptionsProps) {
  const { t } = useTranslation();
  const visitor = useVisitorMode();
  if (visitor) return <VisitorSignInCard>{t('industry.visitorOwnedStock')}</VisitorSignInCard>;
  return (
    <>
      <OwnedStockScopeControl
        scope={scope}
        detectedStock={detectedStock}
        detection={detection}
        onChange={onScopeChange}
      />
      <div className="space-y-1">
        <FilterChip
          label={t('industry.includeCorpAssets')}
          selected={includeCorpAssets}
          disabled={!corpAvailable}
          onToggle={() => onIncludeCorpAssetsChange(!includeCorpAssets)}
        />
        <p className="text-xs text-text-dim">
          {corpAvailable
            ? t('industry.includeCorpAssetsTooltip')
            : t('industry.includeCorpAssetsUnavailable')}
        </p>
      </div>
      {onCountOwnedOreChange && (
        <div className="space-y-1">
          <FilterChip
            label={t('industry.countOwnedOre')}
            selected={countOwnedOre}
            onToggle={() => onCountOwnedOreChange(!countOwnedOre)}
          />
          <p className="text-xs text-text-dim">{t('industry.countOwnedOreHint')}</p>
        </div>
      )}
      <div className="flex items-center gap-2 border-t border-line pt-3 text-xs">
        <span className="flex-1 text-text-dim">{t('industry.ownedControl.fill')}</span>
        <Button size="sm" onClick={onFillAll}>
          {includesJobs ? t('industry.useAllWithJobs') : t('industry.useAllOwned')}
        </Button>
        <Button size="sm" onClick={onClearAll}>
          {t('industry.useNoneOwned')}
        </Button>
      </div>
    </>
  );
}
