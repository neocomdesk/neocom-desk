import type { TFunction } from 'i18next';
import type { PlanetType } from '@/engine/pi/goalTypes';
import type { MapTier } from './mapModel';

export const planetName = (t: TFunction, type: PlanetType): string => t(`pi.planetType.${type}`);

export const tierName = (t: TFunction, tier: MapTier): string => t(`piMap.tier.${tier}.name`);

export const tierWithCode = (t: TFunction, tier: MapTier): string =>
  t('piMap.tierWithCode', { name: tierName(t, tier), tier });
