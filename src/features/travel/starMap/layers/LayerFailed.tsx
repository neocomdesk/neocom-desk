import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import type { LayerData } from './types';

export function LayerFailed({ data }: { data: LayerData<unknown> }) {
  const { t } = useTranslation();
  if (data.status !== 'failed') return null;
  return (
    <span className="flex items-center gap-2 text-sm text-warning">
      {t('travel.starMap.layerFailed')}
      {data.retry && (
        <Button size="sm" onClick={data.retry}>
          {t('common.retry')}
        </Button>
      )}
    </span>
  );
}
