import { useTranslation } from 'react-i18next';
import { DataTable, type DataTableColumn } from '@/components/ui';
import type { SupplyRow } from '@/engine/industry/mineralSourcing';
import { ItemInfoLink } from '@/features/entities';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatCount } from '@/lib/formatCount';
import { useIsPhone } from '@/lib/useIsPhone';
import { HaveCell } from '../EditableCell';
import { useEditedCell } from '../useEditedCell';
import { OreName } from './OreName';

const NUMERIC = 'whitespace-nowrap tabular-nums';
const amount = (value: number) => (value > 0 ? formatCount(value) : '—');

export function SupplyTable({
  rows,
  name,
  available,
  onSetHave,
}: {
  rows: readonly SupplyRow[];
  name: (typeId: number) => string;
  available: (typeId: number) => number;
  onSetHave: (typeId: number, quantity: number | undefined) => void;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const cell = useEditedCell();
  const material: DataTableColumn<SupplyRow> = {
    id: 'material',
    header: t('industry.minerals.mineralColumn'),
    render: (r) =>
      isPhone ? (
        <ItemInfoLink typeId={r.typeId} itemName={name(r.typeId)}>
          {name(r.typeId)}
        </ItemInfoLink>
      ) : (
        <OreName typeId={r.typeId} name={name(r.typeId)} />
      ),
  };
  const toBuy: DataTableColumn<SupplyRow> = {
    id: 'toBuy',
    header: t('industry.minerals.toBuyColumn'),
    align: 'right',
    className: NUMERIC,
    render: (r) =>
      r.toBuy > 0 ? (
        <span className="font-semibold">{formatCount(r.toBuy)}</span>
      ) : (
        <span className="text-success">{t('industry.minerals.covered')}</span>
      ),
  };
  const figure = (id: 'need' | 'fromOre', header: string): DataTableColumn<SupplyRow> => ({
    id,
    header,
    align: 'right',
    className: NUMERIC,
    render: (r) => amount(r[id]),
  });
  const short = (value: number) => (value > 0 ? formatCompactNumber(value) : '—');
  const compact = (id: 'need' | 'fromOre', header: string): DataTableColumn<SupplyRow> => ({
    ...figure(id, header),
    render: (r) => short(r[id]),
  });
  const have: DataTableColumn<SupplyRow> = {
    id: 'have',
    header: t('industry.minerals.haveColumn'),
    align: 'right',
    className: `${NUMERIC} *:items-end`,
    render: (r) => (
      <HaveCell
        id={r.typeId}
        name={name(r.typeId)}
        owned={r.have}
        cell={cell}
        hint={
          isPhone && available(r.typeId) > 0 ? (
            <span className="text-xs whitespace-nowrap text-text-dim">
              {t('industry.minerals.inAssets', {
                amount: formatCompactNumber(available(r.typeId)),
              })}
            </span>
          ) : null
        }
        onCommit={(quantity) => onSetHave(r.typeId, quantity)}
      />
    ),
  };
  const columns: DataTableColumn<SupplyRow>[] = isPhone
    ? [
        { ...material, stickyStart: true },
        compact('need', t('industry.minerals.needColumn')),
        have,
        compact('fromOre', t('industry.minerals.fromOreColumn')),
        {
          ...toBuy,
          render: (r) => (
            <>
              {r.toBuy > 0 ? (
                <span className="font-semibold">{short(r.toBuy)}</span>
              ) : (
                <span className="text-success">{t('industry.minerals.covered')}</span>
              )}
              {r.spare > 0 && (
                <span className="block text-xs text-text-dim">+{short(r.spare)}</span>
              )}
            </>
          ),
        },
      ]
    : [
        material,
        figure('need', t('industry.minerals.needColumn')),
        {
          id: 'inAssets',
          header: t('industry.minerals.inAssetsColumn'),
          align: 'right',
          className: NUMERIC,
          render: (r) => amount(available(r.typeId)),
        },
        have,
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
      responsive="table"
      stickyHeader={false}
      density={isPhone ? 'compact' : 'default'}
    />
  );
}
