import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  EmptyState,
  FilterChip,
  IconButton,
  LiveStatus,
  IskAmount,
  LoadFailedState,
  Panel,
  Spinner,
} from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import * as Icon from '@/components/ui/icons';
import {
  FALLBACK_FLOOR_SHARE,
  LIST_PREMIUM,
  type SpendFloor,
  type SpendPlanRow,
  type SpendStop,
} from '@/engine/loyalty/spendPlan';
import { writeToClipboard } from '@/lib/clipboard';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact } from '@/lib/isk';
import type { AsyncLoad } from '@/lib/useAsyncLoad';
import type { LoyaltyOfferRow } from './offerRows';
import { formatIskPerLp } from './offerRowDisplay';
import {
  LISTING_DAYS,
  type CurrencyPlanView,
  type LpPlanView,
  type SpendPlanView,
} from './useSpendPlan';
import { stockLocationLabel } from '@/features/industry/ownedStockDetection';
import type { Translate } from '@/lib/translate';

const ROUTE_KEYS = {
  build: 'loyaltyStore.spendPlan.routeBuild',
  list: 'loyaltyStore.spendPlan.routeList',
  now: 'loyaltyStore.spendPlan.routeNow',
} as const;

type Step = keyof typeof ROUTE_KEYS;

const STEPS = Object.keys(ROUTE_KEYS) as Step[];

function lineName(row: LoyaltyOfferRow): string {
  return row.isBlueprint ? (row.productName ?? row.itemName) : row.itemName;
}

const noteClassName = 'text-[0.6875rem] text-text-dim';

export function SpendLpButton({
  playerLp,
  lpAccess = null,
  rankable,
  loading,
  open,
  currency = null,
  onClick,
}: {
  playerLp: number | null;
  lpAccess?: 'signedOut' | 'noScope' | null;
  rankable: boolean;
  loading: boolean;
  open: boolean;
  currency?: { held: number } | null;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const lpReason =
    playerLp === null
      ? lpAccess === 'signedOut'
        ? t('loyaltyStore.spendPlan.lpSignedOut')
        : lpAccess === 'noScope'
          ? t('loyaltyStore.spendPlan.lpNoScope')
          : t('loyaltyStore.spendPlan.lpUnknown')
      : playerLp <= 0
        ? t('loyaltyStore.spendPlan.lpNone')
        : null;
  const holdingReason = currency?.held === 0 ? t('loyaltyStore.spendPlan.currencyNone') : null;
  const reason =
    (currency ? holdingReason : lpReason) ??
    (rankable ? null : t('loyaltyStore.spendPlan.noRankedOffers'));
  const label = currency
    ? t('loyaltyStore.spendPlan.actionCurrency')
    : playerLp !== null && reason === null
      ? t('loyaltyStore.spendPlan.actionWithLp', { lp: formatCount(playerLp) })
      : t('loyaltyStore.spendPlan.action');
  return (
    <FilterChip
      label={label}
      selected={open}
      expanded={open}
      disabled={!open && (reason !== null || loading)}
      tooltip={
        reason ??
        t(
          currency
            ? 'loyaltyStore.spendPlan.actionCurrencyHint'
            : 'loyaltyStore.spendPlan.actionHint'
        )
      }
      onToggle={onClick}
    />
  );
}

type PlanRow = SpendPlanRow & { row: LoyaltyOfferRow };

const FLOOR_KEYS = {
  yours: 'loyaltyStore.spendPlan.stopFloorYours',
  market: 'loyaltyStore.spendPlan.stopFloorMarket',
  best: 'loyaltyStore.spendPlan.stopFloorBest',
} as const satisfies Record<SpendFloor['source'], string>;

function turnInsToBuy(r: PlanRow): string[] {
  return r.turnIns
    .filter((line) => line.bought > 0)
    .map((line) => {
      const name = r.row.requiredItems.find((item) => item.typeId === line.typeId)?.name;
      return `${formatCount(line.bought)}× ${name ?? `#${line.typeId}`}`;
    });
}

function ownedNote(r: PlanRow, view: LpPlanView, t: Translate): string | null {
  const owned = r.turnIns.reduce((sum, line) => sum + line.owned, 0);
  if (owned <= 0) return null;
  const unitsByLabel = new Map<string, number>();
  for (const line of r.turnIns) {
    if (line.owned <= 0) continue;
    for (const placement of view.ownedPlacements.get(line.typeId) ?? []) {
      const label = stockLocationLabel(placement, view.locationNames, t);
      unitsByLabel.set(label, (unitsByLabel.get(label) ?? 0) + placement.quantity);
    }
  }
  const labels = [...unitsByLabel].sort((a, b) => b[1] - a[1]).map(([label]) => label);
  if (labels.length === 0) return t('loyaltyStore.spendPlan.ownedUsed', { count: owned });
  return labels.length === 1
    ? t('loyaltyStore.spendPlan.ownedAt', { count: owned, place: labels[0] })
    : t('loyaltyStore.spendPlan.ownedAtMore', {
        count: owned,
        place: labels[0],
        more: labels.length - 1,
      });
}

function StopLine({ stop, view }: { stop: SpendStop; view: LpPlanView }) {
  const { t } = useTranslation();
  const stopped = stop.offerId === null ? undefined : view.rowsById.get(stop.offerId);
  const name = stopped ? lineName(stopped) : null;
  const rate = stop.iskPerLp === null ? '' : formatIskPerLp(stop.iskPerLp);
  let text: string;
  switch (stop.reason) {
    case 'lpExhausted':
      text = t('loyaltyStore.spendPlan.stopLp', { lp: formatCount(view.result.lpLeft), name });
      break;
    case 'marketFull':
      text = t('loyaltyStore.spendPlan.stopMarketFull', { days: LISTING_DAYS });
      break;
    case 'nothingProfitable':
      text =
        view.candidates === 0
          ? t('loyaltyStore.spendPlan.noRankedOffers')
          : name === null
            ? t('loyaltyStore.spendPlan.stopUnpriced')
            : t('loyaltyStore.spendPlan.stopLoss', { name });
      break;
    case 'wallet':
      text = t('loyaltyStore.spendPlan.stopWallet', {
        name,
        wallet: formatIskCompact(view.walletBalance ?? 0),
      });
      break;
    case 'belowFloor': {
      const floor = stop.floor!;
      text = t(FLOOR_KEYS[floor.source], {
        name,
        rate,
        floor: formatIskPerLp(floor.rate),
        best: floor.source === 'best' ? formatIskPerLp(floor.best) : '',
        share: Math.round(FALLBACK_FLOOR_SHARE * 100),
      });
      break;
    }
  }
  return <p>{text}</p>;
}

interface TodoLine {
  key: string;
  step: Step;
  name: string;
  units: number;
  unitPrice: number;
  isk: number;
  notes: string[];
  row: LoyaltyOfferRow | null;
}

function todoLine(
  line: SpendPlanRow,
  row: LoyaltyOfferRow,
  t: Translate,
  currency: string,
  owned: string | null
): TodoLine {
  const toBuy = turnInsToBuy({ ...line, row });
  return {
    key: `${line.offerId}:${line.route}`,
    step: row.isBlueprint ? 'build' : line.route,
    name: lineName(row),
    units: line.units,
    unitPrice: line.revenue / line.units,
    isk: line.profit,
    notes: [
      t('loyaltyStore.spendPlan.tradeFor', {
        times: formatCount(line.redemptions),
        total: formatCount(line.lpSpent),
        item: currency,
      }),
      ...(toBuy.length > 0
        ? [t('loyaltyStore.spendPlan.buyFirst', { items: toBuy.join(', ') })]
        : []),
      ...(owned === null ? [] : [owned]),
    ],
    row,
  };
}

function CopyMaterials({ text }: { text: string }) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'ok' | 'failed'>(2000);
  const feedback =
    copied &&
    t(copied === 'ok' ? 'loyaltyStore.spendPlan.copied' : 'loyaltyStore.spendPlan.copyFailed');
  const label = t('loyaltyStore.spendPlan.copyMaterials');
  return (
    <>
      <LiveStatus>{feedback}</LiveStatus>
      <IconButton
        size="sm"
        icon={copied === 'ok' ? <Icon.Done /> : <Icon.CopyToClipboard />}
        label={label}
        tooltip={feedback ?? t('loyaltyStore.spendPlan.copyHint')}
        visibleLabel={feedback ?? label}
        onClick={() =>
          void writeToClipboard(text).then(
            () => flash('ok'),
            () => flash('failed')
          )
        }
      />
    </>
  );
}

function mergeSameItem(lines: readonly TodoLine[]): TodoLine[] {
  const merged = new Map<string, TodoLine>();
  for (const line of lines) {
    const key = `${line.step}:${line.name}`;
    const into = merged.get(key);
    merged.set(
      key,
      into
        ? {
            ...into,
            units: into.units + line.units,
            isk: into.isk + line.isk,
            notes: [...into.notes, ...line.notes],
            row: into.row ?? line.row,
          }
        : line
    );
  }
  return [...merged.values()];
}

function TodoList({
  total,
  spend,
  lines,
  footnote,
  help,
  multibuy,
  onSelectOffer,
}: {
  multibuy: string;
  total: number;
  spend: number;
  lines: readonly TodoLine[];
  footnote: string | null;
  help: ReactNode;
  onSelectOffer: (row: LoyaltyOfferRow) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3 px-3 py-2">
      <div className="tabular-nums">
        <p className="text-3xl font-semibold text-isk-pos">
          <IskAmount value={total} decimals={1} />
          <span className="ml-2 text-sm font-normal text-text-dim">
            {t('loyaltyStore.spendPlan.totalIsk')}
          </span>
        </p>
        <p className={noteClassName}>
          {spend > 0 && (
            <span className="mr-3">
              {t('loyaltyStore.spendPlan.upFront', { value: formatIskCompact(spend) })}
            </span>
          )}
          {footnote !== null && <span className="mr-3">{footnote}</span>}
          <HintText content={help}>{t('loyaltyStore.spendPlan.how')}</HintText>
        </p>
      </div>
      {STEPS.map((step) => {
        const group = mergeSameItem(lines)
          .filter((line) => line.step === step)
          .sort((a, b) => b.isk - a.isk);
        if (group.length === 0) return null;
        return (
          <section key={step} aria-label={t(ROUTE_KEYS[step])}>
            <div className="flex items-center justify-between gap-3 border-b border-line pb-1">
              <h3 className="text-base font-semibold text-text">{t(ROUTE_KEYS[step])}</h3>
              {step === 'build' && multibuy !== '' && <CopyMaterials text={multibuy} />}
            </div>
            <ul>
              {group.map((line) => (
                <li
                  key={line.key}
                  className="flex items-start gap-3 border-b border-line/50 py-1.5"
                >
                  <span className="w-14 shrink-0 text-right text-base font-semibold tabular-nums text-text">
                    {formatCount(line.units)}×
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    {line.row ? (
                      <button
                        type="button"
                        className="text-left text-sm text-accent hover:underline"
                        onClick={() => onSelectOffer(line.row!)}
                      >
                        {line.name}
                      </button>
                    ) : (
                      <span className="text-sm text-text">{line.name}</span>
                    )}
                    <span className={noteClassName}>
                      {t(
                        step === 'now'
                          ? 'loyaltyStore.spendPlan.priceEach'
                          : 'loyaltyStore.spendPlan.listAt',
                        { price: formatIskCompact(line.unitPrice) }
                      )}
                    </span>
                    {line.notes.map((note) => (
                      <span key={note} className={noteClassName}>
                        {note}
                      </span>
                    ))}
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-isk-pos">
                    +{formatIskCompact(line.isk)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Rules() {
  const { t } = useTranslation();
  return (
    <p>
      {t('loyaltyStore.spendPlan.planNote', {
        percent: Math.round(LIST_PREMIUM * 100),
        days: LISTING_DAYS,
      })}
    </p>
  );
}

function PlanBody({
  view,
  onSelectOffer,
}: {
  view: LpPlanView;
  onSelectOffer: (row: LoyaltyOfferRow) => void;
}) {
  const { t } = useTranslation();
  const { result } = view;

  if (result.rows.length === 0) {
    return (
      <EmptyState
        title={
          result.stop.reason === 'nothingProfitable' && view.candidates > 0
            ? t('loyaltyStore.spendPlan.empty')
            : t('loyaltyStore.spendPlan.emptyStopped')
        }
        hint={<StopLine stop={result.stop} view={view} />}
      />
    );
  }

  const lines = result.rows.flatMap((line) => {
    const row = view.rowsById.get(line.offerId);
    return row ? [todoLine(line, row, t, 'LP', ownedNote({ ...line, row }, view, t))] : [];
  });
  return (
    <TodoList
      total={result.totals.profit}
      spend={result.totals.purchases}
      lines={lines}
      multibuy={view.multibuy}
      footnote={t('loyaltyStore.spendPlan.lpLeft', { lp: formatCount(result.lpLeft) })}
      help={
        <div className="flex flex-col gap-1">
          <Rules />
          <p>{t('loyaltyStore.spendPlan.meta')}</p>
          <StopLine stop={result.stop} view={view} />
          {view.walletBalance === null && <p>{t('loyaltyStore.spendPlan.walletUnknown')}</p>}
          {result.unpriced.length > 0 && (
            <p>{t('loyaltyStore.spendPlan.unpriced', { count: result.unpriced.length })}</p>
          )}
        </div>
      }
      onSelectOffer={onSelectOffer}
    />
  );
}

function CurrencyPlanBody({
  view,
  onSelectOffer,
}: {
  view: CurrencyPlanView;
  onSelectOffer: (row: LoyaltyOfferRow) => void;
}) {
  const { t } = useTranslation();
  if (view.currencies.length === 0)
    return <EmptyState title={t('loyaltyStore.spendPlan.currencyNone')} />;
  const lines = view.currencies.flatMap(({ typeId, name, left, result }) => [
    ...result.rows.map((line) => todoLine(line, view.rowsById.get(line.offerId)!, t, name, null)),
    ...left.parts.map((part) => ({
      key: `left:${typeId}:${part.route}`,
      step: part.route,
      name,
      units: part.units,
      unitPrice: part.unitPrice,
      isk: part.value,
      notes: [t('loyaltyStore.spendPlan.alreadyYours', { total: formatCount(part.units) })],
      row: null,
    })),
  ]);
  return (
    <TodoList
      total={view.currencies.reduce((sum, c) => sum + c.result.totals.profit + c.left.value, 0)}
      spend={view.currencies.reduce((sum, c) => sum + c.result.totals.purchases, 0)}
      lines={lines}
      multibuy={view.multibuy}
      footnote={
        view.currencies
          .filter((c) => c.result.lpLeft > c.left.units)
          .map((c) =>
            t('loyaltyStore.spendPlan.unsold', {
              total: formatCount(c.result.lpLeft - c.left.units),
              item: c.name,
            })
          )
          .join(' · ') || null
      }
      help={<Rules />}
      onSelectOffer={onSelectOffer}
    />
  );
}

export function SpendPlanPanel({
  plan,
  onSelectOffer,
  onClose,
  currency = false,
}: {
  currency?: boolean;
  plan: AsyncLoad<SpendPlanView>;
  onSelectOffer: (row: LoyaltyOfferRow) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Panel
      title={t(currency ? 'loyaltyStore.spendPlan.actionCurrency' : 'loyaltyStore.spendPlan.title')}
      padded={false}
      actions={
        <IconButton
          icon={<Icon.Close />}
          label={t('loyaltyStore.spendPlan.close')}
          size="sm"
          onClick={onClose}
        />
      }
    >
      {plan.status === 'ready' ? (
        'currencies' in plan.data ? (
          <CurrencyPlanBody view={plan.data} onSelectOffer={onSelectOffer} />
        ) : (
          <PlanBody view={plan.data} onSelectOffer={onSelectOffer} />
        )
      ) : plan.status === 'failed' ? (
        <LoadFailedState onRetry={plan.retry} />
      ) : (
        <Spinner
          size="sm"
          showLabel
          label={t('loyaltyStore.walkedLoading')}
          className="px-3 py-2 text-[0.6875rem]"
        />
      )}
    </Panel>
  );
}
