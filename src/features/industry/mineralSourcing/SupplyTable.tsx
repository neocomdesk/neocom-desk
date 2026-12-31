import { useTranslation } from 'react-i18next';
import { DataTable, type DataTableColumn } from '@/components/ui';
import type { SupplyRow } from '@/engine/industry/mineralSourcing';
import { formatCount } from '@/lib/formatCount';
import { useIsPhone } from '@/lib/useIsPhone';
import { OreName } from './OreName';

const NUMERIC = 'whitespace-nowrap tabular-nums';
const amount = (value: number) => (value > 0 ? formatCount(value) : '—');

export function SupplyTable({
  rows,
  name,
}: {
  rows: readonly SupplyRow[];
  name: (typeId: number) => string;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const material: DataTableColumn<SupplyRow> = {
    id: 'material',
    header: t('industry.minerals.mineralColumn'),
    primary: true,
    render: (r) => <OreName typeId={r.typeId} name={name(r.typeId)} />,
  };
  const toBuy: DataTableColumn<SupplyRow> = {
    id: 'toBuy',
    header: t('industry.minerals.toBuyColumn'),
    align: 'right',
    stackEdge: 'end',
    className: NUMERIC,
    render: (r) =>
      r.toBuy > 0 ? (
        <span className="font-semibold">{formatCount(r.toBuy)}</span>
      ) : (
        <span className="text-success">{t('industry.minerals.covered')}</span>
      ),
  };
  const figure = (id: 'need' | 'have' | 'fromOre', header: string): DataTableColumn<SupplyRow> => ({
    id,
    header,
    align: 'right',
    className: NUMERIC,
    render: (r) => amount(r[id]),
  });
  const columns: DataTableColumn<SupplyRow>[] = isPhone
    ? [
        material,
        toBuy,
        {
          id: 'yours',
          header: t('industry.minerals.needColumn'),
          render: (r) =>
            t('industry.minerals.supplyLine', {
              need: formatCount(r.need),
              have: amount(r.have),
              ore: amount(r.fromOre),
            }),
        },
      ]
    : [
        material,
        figure('need', t('industry.minerals.needColumn')),
        figure('have', t('industry.minerals.haveColumn')),
        figure('fromOre', t('industry.minerals.fromOreColumn')),
        toBuy,
        {
          id: 'spare',
          header: t('industry.minerals.spareColumn'),
          align: 'right',
          className: `${NUMERIC} text-text-dim`,
          render: (r) => (r.spare > 0 ? `+${formatCount(r.spare)}` : ''),
        },
      ];
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.typeId}
      label={t('industry.minerals.supplyTitle')}
      stackLayout="dense"
    />
  );
}
