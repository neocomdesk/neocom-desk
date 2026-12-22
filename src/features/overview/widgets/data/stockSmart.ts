import type { DeadlineSeverity } from '@/engine/character/severity';
import { formatNumber } from '@/lib/numberLocale';
import type { Translate } from '@/lib/translate';
import { STOCK_PATH } from './builderKit';
import type { StockItemRow } from './stockCharts';
import { smartGroups } from './smartGroups';
import type { SmartItem, SmartLead, SmartModel } from './types';

const W = 'overview.widgets.stock';
const S = `${W}.smart`;

const shortTone = ({ toSource, status }: StockItemRow): DeadlineSeverity =>
  toSource <= 0 ? 'clear' : status === 'out' ? 'critical' : status === 'low' ? 'warning' : 'clear';

const SHORT_RANK: Partial<Record<DeadlineSeverity, number>> = { critical: 0, warning: 1 };

const work = (row: StockItemRow): number =>
  row.toSource > 0
    ? (SHORT_RANK[shortTone(row)] ?? 2)
    : row.fromHangar > 0
      ? 3
      : row.fromJobs > 0
        ? 4
        : 5;

function stockItem(t: Translate, row: StockItemRow, market: string | undefined): SmartItem {
  const short = row.toSource > 0;
  return {
    key: row.key,
    picture: { kind: 'item', typeId: row.typeId },
    name: row.name,
    detail: market,
    facts: [
      market,
      t(`${S}.listedOf`, { listed: formatNumber(row.listed), target: formatNumber(row.target) }),
      row.fromHangar > 0
        ? t(`${S}.readyCount`, { amount: formatNumber(row.fromHangar) })
        : undefined,
      row.fromJobs > 0 ? t(`${S}.jobsCount`, { amount: formatNumber(row.fromJobs) }) : undefined,
    ].filter((fact): fact is string => fact !== undefined),
    value: short ? formatNumber(row.toSource) : t(`${S}.covered`),
    note: short ? t(`${S}.toSource`) : undefined,
    tone: shortTone(row),
    stock: {
      target: row.target,
      listed: row.listed,
      ready: row.fromHangar,
      jobs: row.fromJobs,
      source: row.toSource,
    },
    to: `${STOCK_PATH}/${encodeURIComponent(row.listId)}`,
  };
}

function stockLead(t: Translate, rows: readonly StockItemRow[]): SmartLead {
  const first = rows[0]!;
  const short = rows.filter((row) => row.toSource > 0).length;
  const item = { pictures: [{ kind: 'item' as const, typeId: first.typeId }], name: first.name };
  if (first.toSource > 0) {
    return {
      ...item,
      state: t(`${W}.rowShort`, { count: formatNumber(first.toSource) }),
      tone: shortTone(first),
      detail: t(`${W}.col.toSource`),
      next: short > 1 ? t(`${S}.moreToSource`, { count: short - 1 }) : undefined,
    };
  }
  const next = t(`${S}.nothingToSource`);
  if (first.fromHangar > 0) {
    return {
      ...item,
      state: t(`${S}.toList`, { amount: formatNumber(first.fromHangar) }),
      tone: 'clear',
      detail: t(`${S}.inHangar`),
      next,
    };
  }
  if (first.fromJobs > 0) {
    return {
      ...item,
      state: t(`${S}.jobsCount`, { amount: formatNumber(first.fromJobs) }),
      tone: 'clear',
      next,
    };
  }
  return { pictures: [], state: t('overview.board.stockAllStocked'), tone: 'clear' };
}

export function stockSmart(t: Translate, items: readonly StockItemRow[]): SmartModel | undefined {
  if (items.length === 0) return undefined;
  const rows = [...items].sort((a, b) => work(a) - work(b));
  const markets = smartGroups(
    rows,
    (row) => row.listId,
    (row) => ({ title: row.market }),
    (row) => stockItem(t, row, undefined)
  );
  const several = markets.length > 1;
  return {
    layout: 'rows',
    lead: stockLead(t, rows),
    sections: [
      {
        key: 'items',
        items: rows.map((row) => stockItem(t, row, several ? row.market : undefined)),
      },
    ],
    ...(several && { groups: markets }),
  };
}
