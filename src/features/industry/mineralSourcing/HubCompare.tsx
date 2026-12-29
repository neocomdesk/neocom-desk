import { useTranslation } from 'react-i18next';
import { Button, DataTable, IskAmount, Spinner, type DataTableColumn } from '@/components/ui';
import { ValueList, ValueRow } from '@/components/ui/ValueList';
import { compareQuotes, type HubQuoteRow, type QuoteProblem } from '@/engine/industry/hubCompare';
import { ORDER_BOOK_TTL_MS } from '@/features/market/orderBook';
import { formatAge } from '@/lib/age';
import { formatCount } from '@/lib/formatCount';
import { useNow } from '@/lib/useNow';
import { useIsPhone } from '@/lib/useIsPhone';
import { COMPARED_HUBS, getTradeHub, type TradeHub } from '@/market/hubs';
import { formatVolume } from '../format';
import type { HubCompareInput, HubComparison } from './useHubComparison';

const PROBLEM_KEY = {
  failed: 'industry.minerals.compareFailed',
  noOrders: 'industry.minerals.compareNoOrders',
  short: 'industry.minerals.compareShort',
  stale: 'industry.minerals.compareStale',
} as const satisfies Record<QuoteProblem, string>;

const hubName = (id: string) => getTradeHub(id)?.systemName ?? id;

export function HubCompare({
  comparison,
  input,
  baseline,
  name,
  disabled,
}: {
  comparison: HubComparison;
  input: HubCompareInput;
  baseline: TradeHub;
  name: (typeId: number) => string;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const now = useNow();
  const isPhone = useIsPhone();
  const phoneColumnGroups = [
    {
      id: 'cost',
      label: t('industry.minerals.compareGroupCost'),
      columnIds: ['total', 'delta'],
    },
    {
      id: 'haul',
      label: t('industry.minerals.compareGroupHaul'),
      columnIds: ['volume', 'age'],
    },
  ];
  const status = comparison.status(input);
  const quotes = comparison.quotes(input);
  const rows = quotes ? compareQuotes(quotes, baseline.id, now, ORDER_BOOK_TTL_MS) : [];
  const baselineRow = rows.find((r) => r.hubId === baseline.id);
  const baselineCompared = COMPARED_HUBS.some((h) => h.id === baseline.id);

  const columns: DataTableColumn<HubQuoteRow>[] = [
    {
      id: 'hub',
      header: t('industry.minerals.hubField'),
      stickyStart: isPhone,
      stickyStartOnPanel: true,
      render: (r) => (
        <span>
          <span className="font-semibold">{hubName(r.hubId)}</span>
          {r.best && (
            <span className="block text-xs text-success">{t('industry.minerals.compareBest')}</span>
          )}
        </span>
      ),
      sortValue: (r) => hubName(r.hubId),
    },
    {
      id: 'total',
      header: t('industry.minerals.compareTotal'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (r) =>
        r.total === null ? (
          <span className="text-warning max-sm:whitespace-normal">
            {t(PROBLEM_KEY[r.problem!])}
          </span>
        ) : (
          <IskAmount value={r.total} decimals={0} />
        ),
      sortValue: (r) => r.total ?? undefined,
    },
    {
      id: 'volume',
      header: t('industry.minerals.volumeColumn'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (r) => (r.lines.length === 0 ? '—' : formatVolume(r.volume)),
      sortValue: (r) => (r.lines.length === 0 ? undefined : r.volume),
    },
    {
      id: 'delta',
      header: t('industry.minerals.compareDiff', { hub: baseline.systemName }),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (r) =>
        r.delta === null ? (
          '—'
        ) : (
          <span>
            {r.delta > 0 ? '+' : ''}
            <IskAmount value={r.delta} decimals={0} />
          </span>
        ),
      sortValue: (r) => r.delta ?? undefined,
    },
    {
      id: 'age',
      header: t('industry.minerals.compareAge'),
      align: 'right',
      className: 'whitespace-nowrap',
      render: (r) => (r.fetchedAt === null ? '—' : formatAge(Math.max(0, now - r.fetchedAt), t)),
      sortValue: (r) => r.fetchedAt ?? undefined,
    },
  ];

  return (
    <section className="space-y-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t('industry.minerals.compareTitle')}</h3>
        <Button
          size="sm"
          disabled={disabled || status === 'loading'}
          onClick={() => comparison.ask(input)}
        >
          {t(quotes ? 'industry.minerals.compareAgain' : 'industry.minerals.compareButton')}
        </Button>
      </div>
      {status === 'loading' && (
        <Spinner size="sm" showLabel label={t('industry.minerals.comparing')} />
      )}
      {quotes && (
        <>
          <DataTable
            stickyHeader={false}
            responsive="table"
            phoneColumnGroups={phoneColumnGroups}
            defaultSort={{ columnId: 'total', direction: 'asc' }}
            columns={columns.filter((c) => baselineCompared || c.id !== 'delta')}
            rows={rows}
            rowKey={(r) => r.hubId}
            label={t('industry.minerals.compareTitle')}
            expandableRow={{
              renderDetail: (r) => (
                <ValueList variant="plain" className="px-3 py-2 text-xs">
                  {r.lines.length === 0 && (
                    <ValueRow label={hubName(r.hubId)} value={t(PROBLEM_KEY[r.problem!])} />
                  )}
                  {r.lines.map((line) => (
                    <ValueRow
                      key={line.typeId}
                      label={`${name(line.typeId)} × ${formatCount(line.units)}`}
                      value={
                        line.cost === null ? (
                          t(PROBLEM_KEY[line.problem!])
                        ) : (
                          <IskAmount value={line.cost} decimals={0} />
                        )
                      }
                    />
                  ))}
                </ValueList>
              ),
            }}
          />
          {rows.every((r) => r.total === null) ? (
            <p className="text-warning">{t('industry.minerals.compareNone')}</p>
          ) : (
            baselineRow?.total === null && (
              <p className="text-text-dim">
                {t('industry.minerals.compareNoBaseline', { hub: baseline.systemName })}
              </p>
            )
          )}
        </>
      )}
    </section>
  );
}
