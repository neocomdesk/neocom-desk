import type { Translate } from '@/lib/translate';
import type { MapTier } from './mapModel';

export const tierName = (t: Translate, tier: MapTier): string => t(`piMap.tier.${tier}.name`);

export const tierWithCode = (t: Translate, tier: MapTier): string =>
  t('piMap.tierWithCode', { name: tierName(t, tier), tier });
