import type { DataTableColumn } from '@/components/ui';
import { COL_DATETIME, COL_ISK, COL_QUANTITY } from '@/components/ui/dataTableWidths';
import type { WalletTransactionCommon } from '@/esi/endpoints';
import { ItemInfoLink } from '@/features/entities';
import { formatCount } from '@/lib/formatCount';
import { formatMarketIsk } from '@/lib/isk';
import { formatTimestamp } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import { iskToneClass } from './format';
import { transactionTotal } from './walletTransactionsCsv';

export interface WalletTransactionBaseColumnsOptions {
  t: Translate;
  timeZone: string | undefined;
  nameFor: (typeId: number) => string;
  widths?: { quantity?: string; unitPrice?: string; total?: string };
}

export function walletTransactionBaseColumns<T extends WalletTransactionCommon>({
  t,
  timeZone,
  nameFor,
  widths = {},
}: WalletTransactionBaseColumnsOptions): DataTableColumn<T>[] {
  return [
    {
      id: 'date',
      header: t('wallet.date'),
      width: COL_DATETIME,
      className: 'whitespace-nowrap text-text-dim',
      render: (txn) => formatTimestamp(new Date(txn.date), timeZone),
      sortValue: (txn) => txn.date,
    },
    {
      id: 'item',
      header: t('wallet.item'),
      primary: true,
      stickyStart: true,
      stickyStartOnPanel: true,
      minWidth: '18ch',
      className: 'truncate',
      render: (txn) => <ItemInfoLink typeId={txn.type_id}>{nameFor(txn.type_id)}</ItemInfoLink>,
      sortValue: (txn) => nameFor(txn.type_id),
    },
    {
      id: 'side',
      header: t('wallet.side'),
      width: '7ch',
      render: (txn) => (txn.is_buy ? t('wallet.buy') : t('wallet.sell')),
      sortValue: (txn) => (txn.is_buy ? 0 : 1),
    },
    {
      id: 'quantity',
      header: t('wallet.quantity'),
      width: widths.quantity ?? COL_QUANTITY,
      align: 'right',
      className: 'tabular-nums',
      stackAffix: { before: t('wallet.stackAffix.quantity') },
      render: (txn) => formatCount(txn.quantity),
      sortValue: (txn) => txn.quantity,
    },
    {
      id: 'unitPrice',
      header: t('wallet.unitPrice'),
      width: widths.unitPrice ?? COL_ISK,
      align: 'right',
      className: 'tabular-nums',
      stackAffix: { before: t('wallet.stackAffix.unitPrice') },
      render: (txn) => formatMarketIsk(txn.unit_price),
      sortValue: (txn) => txn.unit_price,
    },
    {
      id: 'total',
      header: t('wallet.total'),
      width: widths.total ?? COL_ISK,
      align: 'right',
      className: 'tabular-nums',
      cardCorner: true,
      cellClassName: (txn) => iskToneClass(transactionTotal(txn)),
      render: (txn) => formatMarketIsk(transactionTotal(txn)),
      sortValue: (txn) => transactionTotal(txn),
    },
  ];
}
