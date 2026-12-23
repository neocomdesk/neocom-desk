import { useTranslation } from 'react-i18next';
import { type PiNames, planetList } from '../piText';
import { MadeMark } from './MadeMark';

export function Made({ planetIds, names }: { planetIds: readonly number[]; names: PiNames }) {
  const { t } = useTranslation();
  if (planetIds.length === 0) return null;
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <MadeMark />
      <span className="sr-only">
        {t('piMap.page.madeSr', { planets: planetList(names, planetIds) })}
      </span>
    </span>
  );
}

export function MadeLegend() {
  const { t } = useTranslation();
  return (
    <span className="flex items-center gap-1 text-[0.6875rem] text-text-dim">
      <MadeMark />
      {t('piMap.page.madeLegend')}
    </span>
  );
}
