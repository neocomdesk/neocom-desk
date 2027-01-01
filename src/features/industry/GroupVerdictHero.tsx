import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { IskAmount, Panel, Spinner } from '@/components/ui';
import { textActionClassName } from '@/components/ui/textActionClassName';
import type { BuildPlanRecord } from '@/db';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import { iskToneClass } from '@/features/character/format';
import { cx } from '@/lib/cx';
import { formatDuration } from '@/lib/duration';
import { hubLabel } from './groupHubLabel';
import type { GroupRollupView } from './groupRollupView';
import { HeroStat, PlanHeroFooter, VerdictPill } from './PlanVerdictHero';

interface GroupVerdictHeroProps {
  name: string;
  plans: readonly BuildPlanRecord[];
  view: GroupRollupView;
  loading: boolean;
  onRetarget: () => void;
  children?: ReactNode;
}

export function GroupVerdictHero({
  name,
  plans,
  view,
  loading,
  onRetarget,
  children,
}: GroupVerdictHeroProps) {
  const { t } = useTranslation();
  const { rollup, savings, verdict, profit } = view;
  const buildIsCheaper = savings !== null && (verdict === 'build' || savings > 0);
  const oneOf = (values: string[]) =>
    new Set(values).size === 1 ? values[0] : t('industry.groupMixed');
  const picked = view.members.some((member) => member.bought);

  return (
    <Panel className="border-line-bright" padded={false}>
      <div data-testid="group-verdict-band">
        <div className="flex flex-col gap-4 p-4">
          <div className="flex min-w-0 items-baseline gap-3">
            <h1 tabIndex={-1} className="truncate text-base font-semibold focus:outline-none">
              {name}
            </h1>
            <span className="shrink-0 text-xs text-text-dim">
              {t('industry.groupMemberCount', { count: plans.length })}
            </span>
          </div>
          {loading ? (
            <div className="py-2">
              <Spinner size="sm" showLabel label={t('common.loading')} />
            </div>
          ) : (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-10">
              <div className="flex min-w-0 flex-col items-start gap-1.5 lg:flex-1">
                <VerdictPill
                  label={t('industry.acquisitionVerdictLabel')}
                  tone={savings === null ? 'muted' : verdict === 'build' ? 'success' : 'warning'}
                >
                  {savings === null ? (
                    t('industry.verdictUnknown')
                  ) : (
                    <Trans
                      t={t}
                      i18nKey={
                        buildIsCheaper ? 'industry.groupVerdictBuild' : 'industry.groupVerdictBuy'
                      }
                      components={{
                        amount: <IskAmount value={Math.abs(savings)} decimals={0} />,
                      }}
                    />
                  )}
                </VerdictPill>
                <p
                  className={cx(
                    'text-3xl leading-tight font-semibold tabular-nums',
                    profit === null ? 'text-text-dim' : iskToneClass(profit)
                  )}
                >
                  <span className="sr-only">{t('industry.hero.profitLabel')} </span>
                  {profit === null ? (
                    t('common.unknown')
                  ) : (
                    <>
                      <IskAmount value={profit} decimals={0} /> ISK
                    </>
                  )}
                </p>
                <p className="text-sm text-text-dim">{t('industry.hero.leadPlain')}</p>
              </div>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:flex-1">
                <HeroStat
                  label={t(picked ? 'industry.groupAsPickedShort' : 'industry.groupCostTotal')}
                >
                  <IskAmount value={rollup.totalCost} decimals={0} />
                </HeroStat>
                <HeroStat label={t('industry.groupCostBuyProducts')}>
                  {rollup.buyCost === null ? (
                    '—'
                  ) : (
                    <IskAmount value={rollup.buyCost} decimals={0} />
                  )}
                </HeroStat>
                <HeroStat label={t('industry.groupCostTime')}>
                  {formatDuration(rollup.seconds)}
                </HeroStat>
              </dl>
            </div>
          )}
          {!loading && rollup.unpriceable && (
            <p className="text-xs text-warning">{t('industry.groupUnpriceable')}</p>
          )}
          {children}
        </div>
        <PlanHeroFooter>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              {t('industry.groupBuyAt')}{' '}
              <span className="text-text">{oneOf(plans.map((p) => hubLabel(p.hubId)))}</span>
            </span>
            <span>
              {t('industry.groupBuildAt')}{' '}
              <span className="text-text">
                {oneOf(
                  plans.map((p) =>
                    [FACILITY_PRESETS[p.facility].name, p.buildSystemName]
                      .filter(Boolean)
                      .join(' · ')
                  )
                )}
              </span>
            </span>
          </span>
          <button
            type="button"
            className={textActionClassName('ml-auto shrink-0')}
            aria-haspopup="dialog"
            onClick={onRetarget}
          >
            {t('industry.retargetGroupAction')}
          </button>
        </PlanHeroFooter>
      </div>
    </Panel>
  );
}
