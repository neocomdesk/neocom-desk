import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { db, type ProductionRunRecord } from '@/db';
import { builtLinks, type BuiltLink } from '@/engine/industry/usedRuns';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';

interface BuiltLinksProps {
  runs: readonly ProductionRunRecord[];
  allRuns: readonly ProductionRunRecord[];
  nameFor: (typeID: number) => string;
  left: number;
}

export function BuiltLinks({ runs, allRuns, nameFor, left }: BuiltLinksProps) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const { usedIn, builtFrom } = builtLinks(runs, allRuns);
  const planIds = [...usedIn, ...builtFrom].flatMap((link) => link.run?.buildPlanId ?? []);
  const plans = useLiveQuery(() => db.buildPlans.bulkGet(planIds), [planIds.join()]);
  const existing = new Set(plans?.flatMap((plan) => plan?.id ?? []));

  const section = (title: string, links: readonly BuiltLink[]) =>
    links.length > 0 && (
      <div className="space-y-1">
        <p className={eyebrowClassName}>{title}</p>
        <ul className="space-y-1 text-xs">
          {links.map(({ run, quantity, cost }, index) => (
            <li key={run?.id ?? index} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                {formatCount(quantity)} ×{' '}
                {!run ? (
                  t('industry.builtDeletedRun')
                ) : existing.has(run.buildPlanId) ? (
                  <Link to={`/industry/plans/${run.buildPlanId}`} className={entityLinkClassName()}>
                    {nameFor(run.productTypeID)}
                  </Link>
                ) : (
                  nameFor(run.productTypeID)
                )}
                {run && (
                  <span className="text-text-dim">
                    {' · '}
                    {formatDateOnly(new Date(run.loggedAt), timeZone)}
                  </span>
                )}
              </span>
              <span className="tabular-nums text-text-dim">{formatIsk(cost)}</span>
            </li>
          ))}
        </ul>
      </div>
    );

  if (usedIn.length === 0 && builtFrom.length === 0) return null;
  return (
    <div className="mt-3 max-w-md space-y-3 border-t border-line pt-3">
      {section(
        `${t('industry.builtUsedIn')} · ${t('industry.builtLeft', { count: left })}`,
        usedIn
      )}
      {section(t('industry.builtFrom'), builtFrom)}
    </div>
  );
}
