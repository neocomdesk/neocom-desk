import { useTranslation } from 'react-i18next';
import { IskAmount, Tooltip } from '@/components/ui';
import { formatIsk } from '@/lib/isk';
import { iskToneClass } from '@/features/character/format';
import { skeletonBarClassName } from '@/components/ui/skeletonBarClassName';
import type { PlanVerdictTag } from './BuildPlanList';

const VERDICT_TAG_CLASS: Record<PlanVerdictTag, string> = {
  sell: 'text-success border-success/50',
  ownUse: 'text-accent border-accent/50',
  buy: 'text-warning border-warning/50',
  unknown: 'text-text-dim border-line',
  fixLocation: 'text-warning border-warning/50',
};

export function VerdictTag({
  verdict,
  buildCost,
  buyCost,
  loading = false,
}: {
  verdict: PlanVerdictTag;
  buildCost?: number | null;
  buyCost?: number | null;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  if (loading) return <PricingBar />;
  const call = verdict === 'sell' || verdict === 'ownUse' || verdict === 'buy' ? verdict : null;
  const label = call
    ? t(`industry.calls.${call}`)
    : verdict === 'fixLocation'
      ? t('industry.reactionBlocked.fixLocationTag')
      : t('industry.verdictTagUnknown');
  const hasCosts = call !== null && buildCost != null && buyCost != null;
  const tag = (
    <span
      role={hasCosts ? 'img' : undefined}
      aria-label={
        hasCosts
          ? t('industry.verdictTagSummary', {
              verdict: label,
              buildCost: t('industry.verdictTagAmount', { amount: formatIsk(buildCost) }),
              buyCost: t('industry.verdictTagAmount', { amount: formatIsk(buyCost) }),
            })
          : undefined
      }
      className={`rounded-xs border px-1.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-widest ${VERDICT_TAG_CLASS[verdict]}`}
    >
      {label}
    </span>
  );
  if (!call || !hasCosts) return tag;
  return (
    <Tooltip
      content={
        <>
          <p className="px-3">{t(`industry.callWhy.${call}`)}</p>
          <table className="w-full border-separate border-spacing-x-3 border-spacing-y-0.5 tabular-nums">
            <tbody>
              <tr>
                <th scope="row" className="text-left font-semibold">
                  {t('industry.verdictTagBuild')}
                </th>
                <td className="text-right">
                  {t('industry.verdictTagAmount', { amount: formatIsk(buildCost) })}
                </td>
              </tr>
              <tr>
                <th scope="row" className="text-left font-semibold">
                  {t('industry.verdictTagBuy')}
                </th>
                <td className="text-right">
                  {t('industry.verdictTagAmount', { amount: formatIsk(buyCost) })}
                </td>
              </tr>
            </tbody>
          </table>
        </>
      }
      openOnTap
    >
      {tag}
    </Tooltip>
  );
}

export function PricingBar() {
  const { t } = useTranslation();
  return (
    <span
      role="img"
      aria-label={t('industry.pricing')}
      className={`${skeletonBarClassName} ml-auto h-3 w-12`}
    />
  );
}

export function MoneyCell({ value, loading }: { value: number | null; loading: boolean }) {
  if (loading) return <PricingBar />;
  if (value === null) return <>—</>;
  return <IskAmount value={value} decimals={0} />;
}

export function RunsCell({ runs }: { runs: number }) {
  return <span className="tabular-nums text-text-dim">{runs > 0 ? runs : '—'}</span>;
}

export function ProfitCell({ profit, muted = false }: { profit: number | null; muted?: boolean }) {
  if (profit === null) return <span className="tabular-nums text-text-dim">—</span>;
  return (
    <span className={`tabular-nums ${muted ? 'text-text-dim' : iskToneClass(profit)}`}>
      {profit > 0 ? '+' : ''}
      <IskAmount value={profit} decimals={0} />
    </span>
  );
}
