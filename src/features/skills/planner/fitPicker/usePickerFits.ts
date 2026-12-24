import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Fitting } from '@/engine/fittings/types';
import { useCorpDoctrineFittings } from '@/features/fittings/corpDoctrineFittings';
import {
  heldFitting,
  inGameRows,
  libraryRowCode,
  savedRows,
  useCommunityFittings,
  useInGameFittings,
  useSavedFittings,
  type LibraryRow,
} from '@/features/fittings/useLibraryFittings';
import { fittingFromCode, useFleetCatalog } from '@/features/fleets/fleetFits';
import { useFleetOps } from '@/features/fleets/fleetStore';
import { useKeyedLoad, useKeptLoad } from '@/lib/useAsyncLoad';
import { typeNameOr } from '@/lib/typeNameOr';
import { loadTypes } from '@/sde/loadSde';
import type { FitSource, PickerFit } from './pickerChoices';

const SOURCE_OF: Record<LibraryRow['source'], FitSource> = {
  saved: 'saved',
  inGame: 'inGame',
  active: 'inGame',
  shared: 'community',
  doctrine: 'corp',
};

async function fittingOf(row: LibraryRow): Promise<Fitting | null> {
  const code = libraryRowCode(row);
  return code === null ? heldFitting(row) : fittingFromCode(code, row.name);
}

export function usePickerFits(characterId: number): { fits: PickerFit[]; loading: boolean } {
  const { t } = useTranslation();
  const saved = useSavedFittings(characterId);
  const inGame = useInGameFittings(characterId);
  const community = useCommunityFittings(characterId);
  const corp = useCorpDoctrineFittings(characterId);
  const ops = useFleetOps();
  const catalog = useFleetCatalog();

  const rows = useMemo<LibraryRow[]>(
    () => [
      ...savedRows(saved.records, saved.hulls),
      ...inGameRows(inGame.result?.data ?? [], inGame.hullNames, (id) =>
        t('common.unknownType', { id })
      ),
      ...community.rows,
      ...corp.rows,
    ],
    [saved.records, saved.hulls, inGame.result, inGame.hullNames, community.rows, corp.rows, t]
  );
  const load = useCallback(async (): Promise<PickerFit[]> => {
    const resolved = await Promise.all(
      rows.map(async (row): Promise<PickerFit[]> => {
        const fitting = await fittingOf(row).catch(() => null);
        if (!fitting) return [];
        return [
          {
            key: row.id,
            source: SOURCE_OF[row.source],
            name: row.name,
            hull: row.hull ?? '',
            from: row.source === 'shared' ? row.communityNames.join(', ') : undefined,
            fitting,
            savedId: row.source === 'saved' ? row.record.id : undefined,
          },
        ];
      })
    );
    return resolved.flat();
  }, [rows]);
  const library = useKeptLoad(
    useKeyedLoad(
      `fits:${rows.map((row) => `${row.id}:${row.name}:${libraryRowCode(row) ?? ''}`).join('|')}`,
      load
    )
  ).data;

  const loadFleet = useCallback(async (): Promise<PickerFit[]> => {
    if (!ops || !catalog) return [];
    const types = await loadTypes();
    return ops.flatMap((op) =>
      op.fits.flatMap((fit) => {
        const fitting = catalog.fromEft(fit.eft);
        if (!fitting) return [];
        return [
          {
            key: `fleet-${op.id}-${fit.id}`,
            source: 'fleet' as const,
            name: fit.name,
            hull: typeNameOr(t, types[String(fit.shipTypeId)]?.name, fit.shipTypeId),
            from: op.name,
            fitting,
          },
        ];
      })
    );
  }, [ops, catalog, t]);
  const fleetKey =
    ops && catalog
      ? `fleet:${ops.flatMap((op) => op.fits.map((fit) => `${op.id}:${op.name}:${fit.name}:${fit.eft}`)).join('|')}`
      : null;
  const fleet = useKeyedLoad(fleetKey, loadFleet).data;

  const loading = !library || inGame.loading || !community.settled || !corp.settled;
  const fits = useMemo(() => [...(library ?? []), ...(fleet ?? [])], [library, fleet]);
  return { fits, loading };
}
