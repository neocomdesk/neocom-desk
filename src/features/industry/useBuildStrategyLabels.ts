import { useTranslation } from 'react-i18next';
import type { BuildStrategy } from '@/engine/industry/autoMakeOrBuy';

export function useBuildStrategyLabels(): Record<BuildStrategy, string> {
  const { t } = useTranslation();
  return {
    'cost-effective': t('industry.buildStrategyCostEffective'),
    build: t('industry.buildStrategyBuild'),
    buy: t('industry.buildStrategyBuy'),
  };
}
