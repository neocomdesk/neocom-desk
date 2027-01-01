import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { GlyphMark } from '@/components/ui/GlyphMark';
import * as Icon from '@/components/ui/icons';
import type { DepthPrice } from '@/engine/industry/depthPrice';
import { formatCompactNumber } from '@/lib/compactNumber';
import { cx } from '@/lib/cx';
import { formatIsk, formatIskCompact } from '@/lib/isk';

function depthIsk(value: number): string {
  return Math.abs(value) >= 1_000_000 ? formatIskCompact(value) : formatIsk(value, 2);
}

function depthPriceText(t: TFunction, depth: DepthPrice): string {
  return depth.covered
    ? t('industry.depthPriceLine', {
        best: depthIsk(depth.best),
        avg: depthIsk(depth.avg),
        need: formatCompactNumber(depth.need),
      })
    : t('industry.depthPriceShort', { listed: formatCompactNumber(depth.listed) });
}

export function DepthPriceLine({ depth }: { depth: DepthPrice }) {
  const { t } = useTranslation();
  return (
    <span
      className={cx(
        'text-[0.6875rem] whitespace-nowrap tabular-nums',
        depth.covered ? 'text-text-dim' : 'text-warning'
      )}
    >
      {depthPriceText(t, depth)}
    </span>
  );
}

export function DepthPriceMark({ depth }: { depth: DepthPrice }) {
  const { t } = useTranslation();
  if (depth.covered && depthIsk(depth.best) === depthIsk(depth.avg)) return null;
  return (
    <GlyphMark
      icon={depth.covered ? Icon.Info : Icon.Warn}
      label={depthPriceText(t, depth)}
      className={depth.covered ? 'text-text-dim' : 'text-warning'}
    />
  );
}
