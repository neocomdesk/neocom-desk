import { useTranslation } from 'react-i18next';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { TraitList } from '@/features/fittings/shipTree/TraitList';
import { loadShipTree } from '@/sde/loadSde';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { skillNameOrFallback } from './skillNameOrFallback';

export function ShipBonusesSection({
  typeId,
  skillNames,
}: {
  typeId: number;
  skillNames: Readonly<Record<number, string>>;
}) {
  const { t } = useTranslation();
  const tree = useAsyncLoad(loadShipTree).data;
  const traits = tree?.ships.find((ship) => ship.typeID === typeId)?.traits;
  if (!traits || traits.length === 0) return null;
  return (
    <div>
      <h3 className={cx(eyebrowClassName, 'border-b border-line pb-1')}>
        {t('ships.info.bonuses.title')}
      </h3>
      <div className="mt-1 text-xs text-text">
        <TraitList
          traits={traits}
          skillName={(id) => skillNameOrFallback(id, skillNames)}
          tone="app"
        />
      </div>
    </div>
  );
}
