import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button, buttonClassName } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { formatList } from '@/lib/listFormat';
import { chainAssumptions } from '../chainEstimateText';
import { piProductHref } from '../piPlanLink';
import type { PlanAdvice } from '../planAdviceModel';
import { useChainEstimates } from '../useChainEstimates';
import { chainSources } from './bestToBuildView';
import type { PlanPage } from './planPage';
import { eitherType, isk, typeList } from './planPageText';
import { Art, Part } from './planParts';

export function ChainPanel({
  typeId,
  advice,
  page,
}: {
  typeId: number;
  advice: PlanAdvice | null;
  page: PlanPage;
}) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const { snapshot, names, priced, planProduct } = page;
  const { pi, colonies } = snapshot;
  const estimate = useChainEstimates(priced && advice ? advice.chainBasis : null, pi)(typeId);
  const sources = useMemo(() => chainSources(typeId, colonies, pi), [typeId, colonies, pi]);
  const missing = sources.missingRawTypeIds;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Art typeId={typeId} size={48} />
        <p className="text-base font-semibold tabular-nums">
          {estimate ? isk(estimate.iskPerDay) : names.type(typeId)}
          {estimate && (
            <span className="text-sm font-normal text-text-dim">{t('piPlan.page.aDay')}</span>
          )}{' '}
          {estimate && (
            <span className="block text-xs font-normal text-text-dim">
              {t('piPlan.page.build.chainsMeta')}
            </span>
          )}
        </p>
      </div>
      <p className="text-sm">
        {missing.length > 0
          ? t('piPlan.page.chain.missing', { items: typeList(names, missing) })
          : sources.makeable
            ? t('piPlan.page.chain.makeable')
            : t('piPlan.page.goal.noHost', { types: eitherType(t, sources.hostTypes) })}
      </p>
      <Part heading={t('piPlan.page.chain.raws')}>
        <ul className="divide-y divide-line">
          {sources.raws.map(({ rawTypeId, hostTypes, ownPlanetIds }) => {
            const mine = ownPlanetIds.length > 0;
            return (
              <li key={rawTypeId} className="flex items-center gap-2 py-2 text-sm">
                <Art typeId={rawTypeId} size={24} />
                <span className="min-w-0 flex-1">
                  {names.type(rawTypeId)}{' '}
                  <span className={cx('block text-xs', mine ? 'text-text-dim' : 'text-warning')}>
                    {mine
                      ? formatList(ownPlanetIds.map(names.planet), 'disjunction')
                      : t('piPlan.page.chain.needsType', { types: eitherType(t, hostTypes) })}
                  </span>
                </span>
                {mine && (
                  <Icon.Done
                    className="size-4 text-success"
                    aria-label={t('piPlan.page.chain.have')}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </Part>
      {estimate && <p className="text-xs text-text-dim">{chainAssumptions(t, estimate)}</p>}
      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <Button variant="primary" size="sm" onClick={() => planProduct(typeId)}>
          {t('piPlan.page.planProduct')}
        </Button>
        <Link to={piProductHref(typeId, search)} className={buttonClassName({ size: 'sm' })}>
          {t('piPlan.page.chain.onMap')}
        </Link>
      </div>
    </div>
  );
}
