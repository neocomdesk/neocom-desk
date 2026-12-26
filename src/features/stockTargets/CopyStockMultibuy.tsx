import { useTranslation } from 'react-i18next';
import { IconButton, LiveStatus } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { multibuyText } from '@/engine/market/haulingPlan';
import type { StockRow } from '@/engine/stockTargets/stockRows';
import { writeToClipboard } from '@/lib/clipboard';
import { useCopyFeedback } from '@/lib/useCopyFeedback';

export function CopyStockMultibuy({
  rows,
  selected,
  nameOf,
}: {
  rows: readonly StockRow[];
  selected: ReadonlySet<number>;
  nameOf: (typeId: number) => string;
}) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'ok' | 'failed'>(2000);
  const anySelected = selected.size > 0;
  const chosen = anySelected ? rows.filter((row) => selected.has(row.typeId)) : rows;
  const text = multibuyText(
    chosen.map((row) => ({ name: nameOf(row.typeId), quantity: row.toSource }))
  );
  const feedback =
    copied && t(copied === 'ok' ? 'stockTargets.table.copied' : 'stockTargets.table.copyFailed');
  const hint = text
    ? t(anySelected ? 'stockTargets.table.copySelectedHint' : 'stockTargets.table.copyShownHint')
    : t(anySelected ? 'stockTargets.table.copySelectedNone' : 'stockTargets.table.copyShownNone');
  const label = t('stockTargets.table.copyMultibuy');
  return (
    <>
      <LiveStatus>{feedback}</LiveStatus>
      <IconButton
        size="sm"
        icon={
          copied === 'ok' ? (
            <Icon.Done />
          ) : copied === 'failed' ? (
            <Icon.Warn className="text-danger" />
          ) : (
            <Icon.CopyToClipboard />
          )
        }
        label={label}
        tooltip={feedback ?? hint}
        visibleLabel={feedback ?? label}
        aria-disabled={!text}
        openOnTap={!text}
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
