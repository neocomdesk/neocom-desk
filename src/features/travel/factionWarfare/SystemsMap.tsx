import { useMemo, useState } from 'react';
import type { StarMapModel } from '@/engine/starMap/model';
import { warzoneModel, type WarzoneLayout } from '@/engine/starMap/warzoneLayout';
import type { MapLayer } from '../starMap/layers/types';
import { StarMap } from '../starMap/StarMap';

export function SystemsMap<T>({
  model,
  values,
  namedIds,
  layer,
  layout,
  selectedId,
  onSelect,
  className,
}: {
  model: StarMapModel;
  values: ReadonlyMap<number, T>;
  namedIds: ReadonlySet<number>;
  layer: MapLayer;
  layout: WarzoneLayout;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  className: string;
}) {
  const [placedFor] = useState({ ids: new Set(values.keys()), namedIds, layout });
  const placed = useMemo(
    () => warzoneModel(model, placedFor.ids, placedFor.namedIds, placedFor.layout),
    [model, placedFor]
  );
  const data = useMemo(() => ({ values, fetchedAt: null, status: 'ready' as const }), [values]);
  return (
    <StarMap
      className={className}
      model={placed}
      layer={layer}
      data={data}
      selectedId={selectedId !== null && placed.byId.has(selectedId) ? selectedId : null}
      onSelect={onSelect}
      hideMyLocation
    />
  );
}
