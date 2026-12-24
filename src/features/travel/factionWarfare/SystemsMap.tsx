import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailedState, Spinner } from '@/components/ui';
import { warzoneModel, type WarzoneLayout } from '@/engine/starMap/warzoneLayout';
import type { MapLayer } from '../starMap/layers/types';
import { StarMap } from '../starMap/StarMap';
import { useStarMapModel } from '../starMap/useStarMapModel';

export function SystemsMap<T>({
  values,
  namedIds,
  layer,
  layout,
  selectedId,
  onSelect,
  className,
}: {
  values: ReadonlyMap<number, T>;
  namedIds: ReadonlySet<number>;
  layer: MapLayer;
  layout: WarzoneLayout;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  className: string;
}) {
  const { t } = useTranslation();
  const map = useStarMapModel();
  const { stretch, gap } = layout;
  const model = useMemo(
    () =>
      map.status === 'ready'
        ? warzoneModel(map.data, new Set(values.keys()), namedIds, { stretch, gap })
        : null,
    [map.status, map.data, values, namedIds, stretch, gap]
  );
  const data = useMemo(() => ({ values, fetchedAt: null, status: 'ready' as const }), [values]);
  if (map.status === 'failed')
    return <LoadFailedState title={t('travel.starMap.loadFailed')} onRetry={map.retry} />;
  if (!model) return <Spinner block="panel" label={t('travel.starMap.loading')} />;
  return (
    <StarMap
      className={className}
      model={model}
      layer={layer}
      data={data}
      selectedId={selectedId !== null && values.has(selectedId) ? selectedId : null}
      onSelect={(id) => onSelect(id !== null && values.has(id) ? id : null)}
      hideMyLocation
    />
  );
}
