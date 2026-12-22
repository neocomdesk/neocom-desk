import { useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, DataTable, Modal, Spinner, type DataTableColumn } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { useTimedToast, NOTICE_MS } from '@/components/ui/useTimedToast';
import { fittingItemCounts } from '@/engine/fittings/fittingExport';
import { pilotEft } from '@/engine/fleets/pilotFit';
import { shoppingList, type ShoppingRow } from '@/engine/fleets/readiness';
import type { FleetOp, FleetSignUp } from '@/engine/fleets/types';
import { exportFitting } from '@/features/fittings/fittingExportText';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useFleetCatalog } from '../fleetFits';
import { useFleetClock } from '../op/useFleetClock';
import { placeNameOf, readAssets } from './assetsForReadiness';
import { StationPicker, type PickedPlace } from './StationPicker';

export function ShoppingListDialog({
  op,
  signUp,
  onClose,
}: {
  op: FleetOp;
  signUp: FleetSignUp;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const clock = useFleetClock();
  const catalog = useFleetCatalog();
  const eft = pilotEft(op, signUp)!;
  const { characterId } = signUp;
  const fitting = catalog?.readWhole(eft) ?? null;
  const [place, setPlace] = useState<PickedPlace | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useTimedToast(notice, () => setNotice(null), NOTICE_MS);

  const load = useCallback(async () => {
    const read = await readAssets(characterId);
    if (!read.ok) return read;
    const list = shoppingList(catalog!.readWhole(eft)!, read.assets, place!.id);
    const shipElsewhere =
      list.shipPlaceId !== null && list.shipPlaceId !== place!.id
        ? await placeNameOf(characterId, list.shipPlaceId, list.shipPlaceType!)
        : null;
    return { ...read, list, shipElsewhere };
  }, [catalog, characterId, eft, place]);
  const result = useKeyedLoad(
    place && fitting ? JSON.stringify([characterId, place.id, eft]) : null,
    load
  );

  const data = place && result.status === 'ready' && result.data.ok ? result.data : null;
  const problem = !catalog
    ? null
    : !fitting
      ? 'fit'
      : result.status === 'failed'
        ? 'missing'
        : result.status === 'ready' && !result.data.ok
          ? result.data.problem
          : null;
  const rows = data?.list.rows ?? [];
  const short = rows.filter((row) => row.missing > 0);

  const copy = async (only: readonly ShoppingRow[] | null) => {
    const source = only ? fitting : (catalog?.fromEft(eft) ?? null);
    if (!source) return;
    const bare = { ...source, implantSet: undefined };
    let owned: Map<number, number> | undefined;
    if (only) {
      owned = fittingItemCounts(bare);
      for (const typeId of owned.keys()) {
        owned.set(
          typeId,
          owned.get(typeId)! - (only.find((r) => r.typeId === typeId)?.missing ?? 0)
        );
      }
    }
    try {
      const text = await exportFitting('multibuy', only ? bare : source, [], owned);
      if (text === null) return;
      await writeToClipboard(text);
      setNotice(t(only ? 'fleets.readiness.copiedShort' : 'fleets.readiness.copiedFit'));
    } catch {
      setNotice(t('fittings.export.copyFailed'));
    }
  };

  const columns: DataTableColumn<ShoppingRow>[] = [
    {
      id: 'item',
      header: t('fleets.readiness.item'),
      primary: true,
      sortValue: (r) => catalog!.typeName(r.typeId),
      render: (r) => (
        <span className="[overflow-wrap:anywhere]">
          {catalog!.typeName(r.typeId)}
          {r.aboard > 0 && (
            <span className="block text-xs text-warning">
              {t('fleets.readiness.aboard', { count: r.aboard })}
            </span>
          )}
        </span>
      ),
    },
    ...(['required', 'available', 'missing'] as const).map((key) => ({
      id: key,
      header: t(`fleets.readiness.${key}`),
      align: 'right' as const,
      sortValue: (r: ShoppingRow) => r[key],
      render: (r: ShoppingRow) => formatCount(r[key]),
    })),
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={t('fleets.readiness.listTitle')}
      footer={
        <DialogFooter>
          <Button onClick={() => void copy(null)}>{t('fleets.readiness.copyFit')}</Button>
          <Button
            variant="primary"
            aria-disabled={short.length === 0 || undefined}
            onClick={() => {
              if (short.length > 0) void copy(short);
            }}
          >
            {t('fleets.readiness.copyShort')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-3 p-4">
        <StationPicker
          id={`${id}-station`}
          characterId={characterId}
          picked={place}
          onPick={setPlace}
        />
        <p className="text-xs text-text-dim">{t('fleets.readiness.counts')}</p>
        {problem && (
          <div className="flex flex-wrap items-center gap-2">
            <InlineError>{t(`fleets.readiness.problem.${problem}`)}</InlineError>
            {problem !== 'fit' && (
              <Button size="sm" onClick={result.retry}>
                {t('common.retry')}
              </Button>
            )}
          </div>
        )}
        {(!catalog || (place && result.status === 'loading' && !problem)) && (
          <Spinner size="sm" label={t('common.loading')} showLabel />
        )}
        {data && (
          <>
            <p className="text-xs text-text-dim [overflow-wrap:anywhere]">
              {t('fleets.readiness.context', {
                pilot: signUp.name,
                place: place!.name,
                time: clock.when(data.at),
              })}
            </p>
            {data.shipElsewhere && (
              <p className="text-sm text-warning [overflow-wrap:anywhere]">
                {t('fleets.readiness.shipElsewhere', { place: data.shipElsewhere })}
              </p>
            )}
            {short.length === 0 && (
              <p className="text-sm text-success">{t('fleets.readiness.noShortfall')}</p>
            )}
            {rows.length > 0 && (
              <DataTable
                label={t('fleets.readiness.listTitle')}
                columns={columns}
                rows={rows}
                rowKey={(r) => r.typeId}
              />
            )}
          </>
        )}
        <p role="status" className="text-xs text-text-dim">
          {notice}
        </p>
      </div>
    </Modal>
  );
}
