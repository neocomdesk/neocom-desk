import { useState, type ComponentType, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CaretToggle,
  DataTable,
  GlyphMark,
  IskAmount,
  Tooltip,
  type DataTableColumn,
} from '@/components/ui';
import { TypeIconLabel } from '@/components/TypeIconLabel';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { GlyphSlash } from '@/components/ui/GlyphSlash';
import * as Icon from '@/components/ui/icons';
import type { IconProps } from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import type { AppraisalItem } from '@/engine/market/appraisal';
import type { MaterialToBuy } from '@/engine/market/appraisalBlueprints';
import {
  daysToClear,
  type AppraisalSellGroups,
  type RefinedMineral,
  type SellPlanReason,
  type SlowReason,
} from '@/engine/market/appraisalSellGroups';
import type { ItemSales } from '@/engine/market/haulingMarket';
import { sum } from '@/engine/math';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { iskGains, iskTone } from '@/lib/signedIsk';
import type { Translate } from '@/lib/translate';
import { useIsPhone } from '@/lib/useIsPhone';

type Sales = (typeId: number) => ItemSales | null;
type MarkedReason = Exclude<
  SellPlanReason,
  'listed' | 'reprocessed' | 'turnIn' | 'build' | 'contract' | 'keep'
>;
export type SellPlanGain = 'listing' | 'buildGain' | 'asIs';

const GAIN_TEXT = {
  listing: {
    header: 'market.appraisal.sellPlan.columnListing',
    help: 'market.appraisal.sellPlan.columnListingHelp',
    affix: 'market.appraisal.sellPlan.listingAffix',
  },
  buildGain: {
    header: 'market.appraisal.sellPlan.columnBuildGain',
    help: 'market.appraisal.sellPlan.columnBuildGainHelp',
    affix: 'market.appraisal.sellPlan.buildGainAffix',
  },
  asIs: {
    header: 'market.appraisal.sellPlan.columnAsIs',
    help: 'market.appraisal.sellPlan.columnAsIsHelp',
    affix: 'market.appraisal.sellPlan.asIsAffix',
  },
} as const;

const LONG_TO_BUY = 6;

const REASON_MARK: Record<MarkedReason, { icon: ComponentType<IconProps>; off: boolean }> = {
  listLess: { icon: Icon.PaysLess, off: false },
  belowMin: { icon: Icon.Filter, off: false },
  noSlot: { icon: Icon.Orders, off: true },
  noSellOrders: { icon: Icon.Market, off: true },
  noRoomAboveBuy: { icon: Icon.Blocked, off: false },
  reprocessFirst: { icon: Icon.Industry, off: false },
};

const MARKED_ORDER = Object.keys(REASON_MARK) as MarkedReason[];

function isMarked(reason: SellPlanReason | undefined): reason is MarkedReason {
  return reason !== undefined && reason in REASON_MARK;
}

function slowHint(quantity: number, reason: SlowReason, sold: ItemSales | null, t: Translate) {
  if (sold === null || sold.daysWithTrades === 0) {
    return t('market.appraisal.sellPlan.slowHintNone');
  }
  if (reason === 'fewDays') {
    return t('market.appraisal.sellPlan.slowHintRarely', {
      count: sold.daysWithTrades,
      days: sold.days,
    });
  }
  return t('market.appraisal.sellPlan.slowHint', {
    perDay: formatCount(Math.round(sold.perDay)),
    quantity: formatCount(quantity),
    days: formatCount(daysToClear(quantity, sold.perDay) ?? 0),
  });
}

function HintPill({ label, hint }: { label: string; hint: string }) {
  return (
    <Tooltip openOnTap content={hint}>
      <span tabIndex={0} className={`inline-flex shrink-0 align-middle ${focusRingClassName}`}>
        <Pill outlined>{label}</Pill>
      </span>
    </Tooltip>
  );
}

function GainCell({
  item,
  groups,
  kind,
}: {
  item: AppraisalItem;
  groups: AppraisalSellGroups;
  kind: SellPlanGain;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const figure = groups.figures.get(item);
  const gain = figure?.gain ?? null;
  const reason = figure?.reason;
  if (gain === null && !isMarked(reason)) {
    return <span data-dense-omit>{t('market.appraisal.sellPlan.noFigure')}</span>;
  }
  return (
    <span className="inline-flex items-center justify-end gap-1.5 tabular-nums">
      {isMarked(reason) && (
        <GlyphMark
          icon={REASON_MARK[reason].icon}
          off={REASON_MARK[reason].off}
          label={t(`market.appraisal.sellPlan.reason.${reason}`, {
            amount: gain === null ? null : formatIsk(Math.abs(gain)),
          })}
          className="text-text-dim"
        />
      )}
      {gain === null ? (
        t('market.appraisal.sellPlan.noFigure')
      ) : (
        <span className={iskTone(gain, 0)}>
          {iskGains(gain, 0) && '+'}
          <IskAmount value={gain} />
        </span>
      )}
      {phone && gain !== null && ` ${t(GAIN_TEXT[kind].affix)}`}
    </span>
  );
}

export function SellPlanLegend({
  items,
  groups,
}: {
  items: readonly AppraisalItem[];
  groups: AppraisalSellGroups;
}) {
  const { t } = useTranslation();
  const shown = new Set(items.map((item) => groups.figures.get(item)?.reason));
  const reasons = MARKED_ORDER.filter((reason) => shown.has(reason));
  if (reasons.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 px-2 text-xs text-text-dim">
      {reasons.map((reason) => {
        const { icon: Glyph, off } = REASON_MARK[reason];
        return (
          <li key={reason} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="relative inline-flex">
              <Glyph size={Icon.ICON_SIZE.sm} />
              {off && <GlyphSlash />}
            </span>
            {t(`market.appraisal.sellPlan.legend.${reason}`)}
          </li>
        );
      })}
    </ul>
  );
}

export function SellPlanTable({
  items,
  groups,
  label,
  gain,
  sales,
  reprocessed,
}: {
  items: readonly AppraisalItem[];
  groups: AppraisalSellGroups;
  label: string;
  gain: SellPlanGain | null;
  sales: Sales;
  reprocessed?: ReadonlyMap<number, number>;
}) {
  const { t } = useTranslation();
  const net = (item: AppraisalItem) => groups.figures.get(item)?.net ?? 0;
  const position = new Map(items.map((item, index) => [item, index]));
  const columns: DataTableColumn<AppraisalItem>[] = [
    {
      id: 'item',
      header: t('market.appraisal.sellPlan.columnItem'),
      primary: true,
      render: (item) => {
        const slow = groups.slow.get(item);
        const sold = groups.figures.get(item)?.sells ?? item;
        const fromOre = reprocessed?.get(item.typeId);
        const copy = groups.figures.get(item)?.copy;
        return (
          <TypeIconLabel typeId={item.typeId} size="md">
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{item.name}</span>
              {copy && copy.copies === item.quantity && copy.me !== null && (
                <span className="text-xs text-text-dim tabular-nums">
                  {t('stockTargets.builder.bpc', { count: copy.runs, me: copy.me })}
                </span>
              )}
              {fromOre !== undefined && (
                <HintPill
                  label={t('market.appraisal.sellPlan.reprocessedPill')}
                  hint={t('market.appraisal.sellPlan.reprocessedHint', {
                    count: fromOre,
                    amount: formatCount(fromOre),
                  })}
                />
              )}
              {slow && (
                <HintPill
                  label={t('market.appraisal.sellPlan.slowPill')}
                  hint={slowHint(sold.quantity, slow, sales(sold.typeId), t)}
                />
              )}
            </span>
          </TypeIconLabel>
        );
      },
      sortValue: (item) => item.name,
    },
    {
      id: 'quantity',
      header: t('market.appraisal.sellPlan.columnQuantity'),
      align: 'right',
      width: '6rem',
      stackAffix: { before: t('market.appraisal.sellPlan.quantityAffix') },
      render: (item) => formatCount(item.quantity),
      sortValue: (item) => item.quantity,
    },
    ...(gain === null
      ? []
      : [
          {
            id: gain,
            header: t(GAIN_TEXT[gain].header),
            headerTooltip: t(GAIN_TEXT[gain].help),
            align: 'right' as const,
            width: '13rem',
            render: (item: AppraisalItem) => <GainCell item={item} groups={groups} kind={gain} />,
            sortValue: (item: AppraisalItem) => groups.figures.get(item)?.gain ?? undefined,
            sortFirst: 'desc' as const,
          },
        ]),
    {
      id: 'value',
      header: t('market.appraisal.sellPlan.columnValue'),
      align: 'right',
      cardCorner: true,
      width: '7rem',
      render: (item) => <IskAmount value={net(item)} />,
      sortValue: net,
      sortFirst: 'desc',
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={items}
      rowKey={(item) => `${item.typeId}-${position.get(item)}`}
      label={label}
      defaultSort={{ columnId: 'item', direction: 'asc' }}
      density="compact"
      hugColumns
      stackLayout="dense"
      mobileSort={gain === 'listing'}
      stickyHeader={false}
    />
  );
}

function SubTable<T extends { typeId: number }>({
  heading,
  figure,
  columns,
  rows,
  sort,
  action,
  fold,
}: {
  heading: string;
  figure?: ReactNode;
  columns: DataTableColumn<T>[];
  rows: readonly T[];
  sort: { columnId: string; direction: 'asc' | 'desc' };
  action?: ReactNode;
  fold?: { open: boolean; onToggle: () => void };
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-x-1">
        {fold && <CaretToggle dense expanded={fold.open} label={heading} onClick={fold.onToggle} />}
        <h4 className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 px-2 text-xs">
          <span className={eyebrowClassName}>{heading}</span>
          {figure !== undefined && <span className="tabular-nums text-text-dim">{figure}</span>}
        </h4>
        {action}
      </div>
      {(fold === undefined || fold.open) && (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.typeId}
          label={heading}
          defaultSort={sort}
          density="compact"
          hugColumns
          stackLayout="dense"
          stickyHeader={false}
        />
      )}
    </div>
  );
}

export function SellPlanToBuy({
  materials,
  action,
}: {
  materials: readonly MaterialToBuy[];
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const long = materials.length > LONG_TO_BUY;
  const heading = t('market.appraisal.sellPlan.toBuy');
  const columns: DataTableColumn<MaterialToBuy>[] = [
    {
      id: 'item',
      header: t('market.appraisal.sellPlan.columnItem'),
      primary: true,
      render: (material) => (
        <TypeIconLabel typeId={material.typeId} size="md">
          {material.name}
        </TypeIconLabel>
      ),
      sortValue: (material) => material.name,
    },
    {
      id: 'quantity',
      header: t('market.appraisal.sellPlan.columnQuantity'),
      align: 'right',
      width: '6rem',
      stackAffix: { before: t('market.appraisal.sellPlan.quantityAffix') },
      render: (material) => formatCount(material.quantity),
      sortValue: (material) => material.quantity,
    },
    {
      id: 'cost',
      header: t('market.appraisal.sellPlan.columnCost'),
      align: 'right',
      cardCorner: true,
      width: '7rem',
      render: (material) => <IskAmount value={material.cost} />,
      sortValue: (material) => material.cost,
      sortFirst: 'desc',
    },
  ];
  const cost = <IskAmount value={sum(materials.map((material) => material.cost))} />;
  return (
    <SubTable
      heading={heading}
      figure={
        long ? (
          <>
            {formatCount(materials.length)} · {cost}
          </>
        ) : (
          cost
        )
      }
      columns={columns}
      rows={materials}
      sort={{ columnId: 'cost', direction: 'desc' }}
      action={action}
      fold={long ? { open, onToggle: () => setOpen((value) => !value) } : undefined}
    />
  );
}

export function SellPlanMinerals({
  minerals,
  names,
}: {
  minerals: readonly RefinedMineral[];
  names: ReadonlyMap<number, string>;
}) {
  const { t } = useTranslation();
  const name = (mineral: RefinedMineral) => names.get(mineral.typeId) ?? String(mineral.typeId);
  const parts = [
    {
      id: 'kept',
      header: t('market.appraisal.sellPlan.section.keep'),
      amountOf: (mineral: RefinedMineral) => mineral.kept,
    },
    {
      id: 'list',
      header: t('market.appraisal.sellPlan.columnToList'),
      amountOf: (mineral: RefinedMineral) => (mineral.to === 'list' ? mineral.surplus : 0),
    },
    {
      id: 'sellNow',
      header: t('market.appraisal.sellPlan.columnToSellNow'),
      amountOf: (mineral: RefinedMineral) => (mineral.to === 'sellNow' ? mineral.surplus : 0),
    },
  ];
  const columns: DataTableColumn<RefinedMineral>[] = [
    {
      id: 'mineral',
      header: t('market.appraisal.sellPlan.columnMineral'),
      primary: true,
      render: (mineral) => (
        <TypeIconLabel typeId={mineral.typeId} size="md">
          {name(mineral)}
        </TypeIconLabel>
      ),
      sortValue: name,
    },
    {
      id: 'quantity',
      header: t('market.appraisal.sellPlan.columnQuantity'),
      align: 'right',
      width: '8rem',
      stackAffix: { before: t('market.appraisal.sellPlan.quantityAffix') },
      render: (mineral) => formatCount(mineral.kept + mineral.surplus),
      sortValue: (mineral) => mineral.kept + mineral.surplus,
      sortFirst: 'desc',
    },
    ...parts
      .filter(({ amountOf }) => minerals.some((mineral) => amountOf(mineral) > 0))
      .map(({ id, header, amountOf }): DataTableColumn<RefinedMineral> => ({
        id,
        header,
        align: 'right',
        width: '10rem',
        stackAffix: { before: `${header} ` },
        render: (mineral) =>
          amountOf(mineral) > 0 ? (
            formatCount(amountOf(mineral))
          ) : (
            <span data-dense-omit>{t('market.appraisal.sellPlan.noFigure')}</span>
          ),
        sortValue: amountOf,
        sortFirst: 'desc',
      })),
  ];
  return (
    <SubTable
      heading={t('market.appraisal.sellPlan.minerals')}
      columns={columns}
      rows={minerals}
      sort={{ columnId: 'mineral', direction: 'asc' }}
    />
  );
}
