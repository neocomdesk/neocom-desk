import type { PlanetType } from '@/engine/pi/goalTypes';
import { formatCount } from '@/lib/formatCount';
import type { Translate } from '@/lib/translate';
import type { ChainEstimateView } from './chainEstimateModel';
import { planetTypeName } from './piText';

export function planetTypeCounts(
  t: Translate,
  planets: readonly PlanetType[]
): { type: PlanetType; label: string }[] {
  const counts = new Map<PlanetType, number>();
  for (const type of planets) counts.set(type, (counts.get(type) ?? 0) + 1);
  return [...counts].map(([type, count]) => ({
    type,
    label:
      count > 1
        ? t('piShared.chain.typeCount', { count, type: planetTypeName(t, type) })
        : planetTypeName(t, type),
  }));
}

export function chainFacts(
  t: Translate,
  view: ChainEstimateView
): { key: string; label: string; value: string }[] {
  const fact = (
    key: 'planets' | 'host' | 'cc' | 'extractors' | 'haul' | 'sale' | 'notCounted',
    value: string
  ) => ({ key, label: t(`piShared.chain.fact.${key}`), value });
  return [
    fact(
      'planets',
      planetTypeCounts(t, view.planets)
        .map(({ label }) => label)
        .join(', ')
    ),
    fact('host', planetTypeName(t, view.hostType)),
    fact(
      'cc',
      t(view.ccAssumed ? 'piShared.chain.levelAssumed' : 'piShared.chain.level', {
        level: view.ccLevel,
      })
    ),
    fact(
      'extractors',
      [
        t('piShared.headsEach', { count: view.headsPerExtractor }),
        t(
          view.rateSource === 'measured'
            ? 'piShared.chain.rateMeasured'
            : 'piShared.chain.rateAssumed',
          { rate: formatCount(view.ratePerHour) }
        ),
      ].join(', ')
    ),
    fact(
      'haul',
      [
        t('piShared.chain.haulValue', {
          m3: formatCount(view.m3PerWeek),
          perHaul: formatCount(view.m3PerHaul),
        }),
        t('piPlan.page.how.every', { count: view.haulDays }),
      ].join(' · ')
    ),
    fact('sale', t('piShared.chain.saleValue')),
    fact('notCounted', t('piShared.chain.jumps')),
  ];
}
