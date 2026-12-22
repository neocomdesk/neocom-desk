import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Disclosure, Modal } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { BuildResult, MaterialPriceBasis, RigKind } from '@/engine/industry/types';
import type { ResolvedStandings } from '@/engine/market/standings';
import type { DepthPrice } from '@/engine/industry/depthPrice';
import type { ProductSellNow } from '@/engine/industry/productSellNow';
import { formatCompactNumber } from '@/lib/compactNumber';
import { cx } from '@/lib/cx';
import { formatDuration } from '@/lib/duration';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { formatCostIndex, formatPercent } from './format';
import { planFeeRates } from './planFeeRates';
import { rigKindLabel } from './rigFitLabels';

export interface BreakdownContext {
  hubName: string;
  materialPriceBasis: MaterialPriceBasis;
  productPriceOverridden?: boolean;
  me: number;
  isReaction: boolean;
  accountingLevel: number;
  brokerRelationsLevel: number;
  standing?: ResolvedStandings;
  systemCostIndex: number | null;
  costIndexSystemName: string;
  productName: string;
  productQuantity: number | null;
  productUnitPrice: number | null;
  planSeconds?: number;
  sellValue?: { forgone: number; breakEvenPrice: number | null } | null;
  sellNow?: ProductSellNow | null;
  hubSellPrice?: number | null;
  costsIncomplete?: boolean;
  nameOf?: (typeID: number) => string;
  depthRows?: readonly { typeID: number; name: string; walk: DepthPrice }[];
}

interface CalculationBreakdownProps {
  open: boolean;
  onClose: () => void;
  result: BuildResult;
  context: BreakdownContext;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className={eyebrowClassName}>{title}</h3>
      <div className="space-y-1.5 text-xs leading-relaxed text-text">{children}</div>
    </section>
  );
}

function LineLabel({ label, math }: { label: string; math?: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span>{label}</span>
      {math && (
        <span className="font-normal tracking-normal text-text-dim normal-case tabular-nums">
          {math}
        </span>
      )}
    </span>
  );
}

function Line({
  label,
  math,
  amount,
  children,
}: {
  label: string;
  math?: string;
  amount?: string;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Disclosure
      label={<LineLabel label={label} math={math} />}
      trailing={amount && <span className="whitespace-nowrap">{amount}</span>}
      expanded={expanded}
      onToggle={() => setExpanded((open) => !open)}
    >
      <div className="space-y-1.5 py-2 pr-2.5 pl-8 text-xs leading-relaxed text-text-dim">
        {children}
      </div>
    </Disclosure>
  );
}

function Amounts({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt>{label}</dt>
          <dd className="text-right text-text tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const LINES = '-mx-2.5 divide-y divide-line border-y border-line';

export function CalculationBreakdown({
  open,
  onClose,
  result,
  context,
}: CalculationBreakdownProps) {
  const { t } = useTranslation();
  const { taxPct, brokerPct } = planFeeRates(context);
  const { hubName: hub, productName: product, productQuantity: quantity, sellNow } = context;
  const forgone = context.sellValue?.forgone ?? 0;
  const profit = result.profit === null ? null : result.profit - forgone;
  const rigRows = result.materials.flatMap((material) =>
    material.subBuild?.rigs ? [{ typeID: material.typeID, rigs: material.subBuild.rigs }] : []
  );
  const depthRows = context.depthRows ?? [];
  const hasBuilt = result.materials.some((material) => material.subBuild);
  const incomplete = context.costsIncomplete || result.unpricedMaterials.length > 0;

  return (
    <Modal open={open} onClose={onClose} title={t('industry.breakdown.title')}>
      <div className="space-y-3">
        {incomplete && (
          <p className="text-xs text-warning">{t('industry.listingPrice.missingCosts')}</p>
        )}
        {depthRows.map(
          ({ typeID, name, walk }) =>
            !walk.covered && (
              <p key={typeID} className="text-xs text-warning">
                {t('industry.breakdown.depthShort', {
                  material: name,
                  listed: formatCount(walk.listed),
                  need: formatCount(walk.need),
                })}
              </p>
            )
        )}

        <div className={LINES}>
          {result.revenue !== null && quantity !== null && context.productUnitPrice !== null && (
            <Line
              label={t('industry.ledger.sale', { name: product })}
              math={t('industry.ledger.quantityTimesPrice', {
                quantity: formatCount(quantity),
                price: formatIsk(context.productUnitPrice),
              })}
              amount={formatIsk(result.revenue)}
            >
              <p>
                {t(
                  context.productPriceOverridden
                    ? 'industry.breakdown.pricesProductOverride'
                    : 'industry.breakdown.pricesProduct',
                  { hub }
                )}
              </p>
              <p>{t('industry.breakdown.revenueAssumption')}</p>
            </Line>
          )}

          {result.salesTax !== null && result.brokerFee !== null && (
            <Line
              label={t('industry.breakdown.feesLabel')}
              math={t('industry.breakdown.feesMath', {
                taxPct: formatPercent(taxPct),
                brokerPct: formatPercent(brokerPct),
              })}
              amount={formatIsk(-(result.salesTax + result.brokerFee))}
            >
              <Amounts
                rows={[
                  [t('industry.salesTax'), formatIsk(-result.salesTax)],
                  [t('industry.brokerFee'), formatIsk(-result.brokerFee)],
                ]}
              />
              <p>
                {t('industry.breakdown.fees', {
                  accounting: context.accountingLevel,
                  broker: context.brokerRelationsLevel,
                  factionStanding: context.standing?.factionStanding ?? 0,
                  corpStanding: context.standing?.corpStanding ?? 0,
                })}
              </p>
              {context.standing?.feeDiscountFactor !== undefined && (
                <p>
                  {t('industry.breakdown.feeDiscount', {
                    hub,
                    pct: formatPercent((1 - context.standing.feeDiscountFactor) * 100),
                  })}
                </p>
              )}
              <p>{t('industry.breakdown.brokerMinimum')}</p>
            </Line>
          )}

          <Line
            label={t('industry.materialCost')}
            math={t(
              context.materialPriceBasis === 'buy'
                ? 'industry.breakdown.materialsMathBuy'
                : 'industry.breakdown.materialsMathSell',
              { hub }
            )}
            amount={formatIsk(-result.materialCost)}
          >
            <p>
              {context.isReaction
                ? t('industry.breakdown.materialsReaction')
                : t('industry.breakdown.materials', { me: context.me })}
            </p>
            {context.materialPriceBasis === 'buy' && (
              <p>
                {t(
                  (context.standing?.safetyTaxPct ?? 0) > 0
                    ? 'industry.breakdown.pricesMaterialsBuyBrokerSafety'
                    : 'industry.breakdown.pricesMaterialsBuyBroker',
                  { pct: formatPercent(brokerPct) }
                )}
              </p>
            )}
            {forgone === 0 && <p>{t('industry.breakdown.pricesOwned')}</p>}
            {hasBuilt && <p>{t('industry.breakdown.pricesBuilt')}</p>}
            <p>{t('industry.breakdown.pricesOre')}</p>
            {depthRows.length > 0 && (
              <div className="space-y-1.5">
                <h3 className={eyebrowClassName}>{t('industry.breakdown.depthTitle')}</h3>
                <p>{t('industry.breakdown.depthIntro', { hub })}</p>
                {depthRows.map(({ typeID, name, walk }) => (
                  <div key={typeID}>
                    <p className="font-semibold text-text">
                      {t('industry.breakdown.depthRow', {
                        material: name,
                        need: formatCompactNumber(walk.need),
                        avg: formatIsk(walk.avg, 2),
                      })}
                    </p>
                    <ul className="tabular-nums">
                      {walk.levels.map((level) => (
                        <li key={level.price}>
                          {t(
                            level.units < level.listed
                              ? 'industry.breakdown.depthLevelPartial'
                              : 'industry.breakdown.depthLevel',
                            {
                              price: formatIsk(level.price, 2),
                              units: formatCount(level.units),
                              listed: formatCount(level.listed),
                            }
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            {rigRows.length > 0 && (
              <div className="space-y-1.5">
                <h3 className={eyebrowClassName}>{t('industry.breakdown.rigsTitle')}</h3>
                <ul>
                  {rigRows.map(({ typeID, rigs }) => (
                    <li key={typeID}>
                      {t('industry.breakdown.rigsRow', {
                        material: context.nameOf?.(typeID) ?? String(typeID),
                        rigs:
                          rigs.length > 0
                            ? rigs.map((kind) => rigKindLabel(kind as RigKind, t)).join(', ')
                            : t('industry.breakdown.rigsNone'),
                      })}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Line>

          <Line
            label={t('industry.jobFee')}
            math={t('industry.breakdown.jobFeeMath', {
              system: context.costIndexSystemName,
              index:
                context.systemCostIndex === null
                  ? t('common.unknown')
                  : formatCostIndex(context.systemCostIndex),
            })}
            amount={formatIsk(-result.jobFee.total)}
          >
            <Amounts
              rows={[
                [t('industry.eiv'), formatIsk(result.jobFee.eiv)],
                [t('industry.costIndexFee'), formatIsk(result.jobFee.grossCost)],
                [t('industry.sccSurcharge'), formatIsk(result.jobFee.sccSurcharge)],
                [t('industry.facilityTaxAmount'), formatIsk(result.jobFee.facilityTax)],
                ...((result.jobFee.regionalTax ?? 0) > 0
                  ? [
                      [
                        t('industry.exordiumTax'),
                        formatIsk(result.jobFee.regionalTax ?? 0),
                      ] as const,
                    ]
                  : []),
              ]}
            />
            <p>{t('industry.breakdown.jobFee')}</p>
          </Line>

          {forgone > 0 && (
            <Line label={t('industry.ledger.ownedNotSold')} amount={formatIsk(-forgone)}>
              <p>{t('industry.breakdown.ownedNotSold')}</p>
            </Line>
          )}

          <div className="flex items-center justify-between gap-2 bg-panel-2 py-3 pr-2.5 pl-8">
            <span className={eyebrowClassName}>
              {profit === null ? t('industry.totalCost') : t('industry.profit')}
            </span>
            <span
              className={cx(
                'text-sm font-medium tabular-nums',
                profit === null ? 'text-text' : profit < 0 ? 'text-isk-neg' : 'text-isk-pos'
              )}
            >
              {formatIsk(profit ?? result.totalCost + forgone)}
            </span>
          </div>
          {sellNow === null && (
            <p className="py-2 pr-2.5 pl-8 text-xs text-text-dim">
              {t('industry.breakdown.sellNowNone', { hub, product })}
            </p>
          )}
          {sellNow && (
            <Line
              label={t('industry.ledger.profitIfSoldNow')}
              math={t('industry.breakdown.sellNowMath', {
                quantity: formatCount(sellNow.quantity),
                price: formatIsk(sellNow.unitPrice),
              })}
              amount={formatIsk(sellNow.profit)}
            >
              <p>{t('industry.breakdown.sellNow', { hub })}</p>
              <p>{t('industry.breakdown.sellNowDepth')}</p>
            </Line>
          )}
          {profit !== null && result.seconds > 0 && (
            <Line
              label={t('industry.iskPerHour')}
              math={t('industry.breakdown.iskPerHourMath', {
                time: formatDuration(result.seconds),
              })}
              amount={formatIsk(profit / (result.seconds / 3600))}
            >
              <p>{t('industry.breakdown.profitIskPerHour')}</p>
              {context.planSeconds !== undefined && (
                <p>
                  {t('industry.breakdown.profitPlanTime', {
                    time: formatDuration(context.planSeconds),
                  })}
                </p>
              )}
            </Line>
          )}
        </div>
      </div>
    </Modal>
  );
}
