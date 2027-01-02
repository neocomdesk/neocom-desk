import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { AssetVsScan } from './useAssetVsMedian';

export function AssetsVsMedianStatus({ scan, ready }: { scan: AssetVsScan; ready: boolean }) {
  const { t } = useTranslation();
  const settled = !scan.loading && !scan.unavailable && scan.pending === 0;
  const thin = scan.checked - scan.byType.size - scan.failed;
  let text: string;
  if (scan.unavailable) text = t('assets.ready.unavailable');
  else if (!settled)
    text = t('assets.ready.checking', {
      checked: scan.checked,
      total: scan.checked + scan.pending,
    });
  else if (!ready) text = t('assets.ready.capped', { count: scan.checked });
  else
    text = [
      t('assets.ready.checked', {
        checked: scan.checked,
        count: scan.total,
        region: scan.regionName,
      }),
      thin > 0 ? t('assets.ready.noHistory', { count: thin }) : '',
      scan.failed > 0 ? t('assets.ready.failed', { count: scan.failed }) : '',
    ]
      .filter(Boolean)
      .join(' ');
  return (
    <div
      data-testid="assets-ready-status"
      className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-3 py-1.5 text-[0.6875rem] text-text-dim tabular-nums"
    >
      <span role="status">{text}</span>
      {(scan.unavailable || (settled && scan.failed > 0)) && (
        <Button size="sm" onClick={scan.retry}>
          {t('assets.ready.retry')}
        </Button>
      )}
      {ready && settled && scan.next > 0 && (
        <Button size="sm" onClick={scan.checkMore}>
          {t('assets.ready.more', { count: scan.next })}
        </Button>
      )}
    </div>
  );
}
