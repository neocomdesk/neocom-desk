import { useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  LiveStatus,
  Modal,
  NeedsConnection,
  Spinner,
  type DataTableColumn,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { fittingItemCounts } from '@/engine/fittings/fittingExport';
import { pilotEft } from '@/engine/fleets/pilotFit';
import { shoppingList, type ShoppingRow } from '@/engine/fleets/readiness';
import type { FleetOp, FleetSignUp } from '@/engine/fleets/types';
import { exportFitting } from '@/features/fittings/fittingExportText';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useIsPhone } from '@/lib/useIsPhone';
import { beginEveLogin } from '@/app/loginFlow';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useFleetCatalog } from '../fleetFits';
import { useFleetClock } from '../op/useFleetClock';
import { placeNameOf, readAssets } from './assetsForReadiness';
import { StationPicker, type PickedPlace } from '@/features/places/StationPicker';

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
  const isPhone = useIsPhone();
  const catalog = useFleetCatalog();
  const eft = pilotEft(op, signUp)!;
  const { characterId } = signUp;
  const fitting = catalog?.readWhole(eft) ?? null;
  const [place, setPlace] = useState<PickedPlace | null>(null);
  const { copied, flash } = useCopyFeedback<'short' | 'fit' | 'shortFailed' | 'fitFailed'>(2000);

  const load = useCallback(async () => {
    const read = await readAssets(characterId);
    if (!read.ok) return read;
    const list = shoppingList(catalog!.readWhole(eft)!, read.assets, place!.id);
    const shipElsewhere =
      list.shipPlaceId !== null && list.shipPlaceId !== place!.id
        ? await placeNameOf(characterId, list.shipPlaceId, list.shipPlaceType!, t)
        : null;
    return { ...read, list, shipElsewhere };
  }, [catalog, characterId, eft, place, t]);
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
      flash(only ? 'short' : 'fit');
    } catch {
      flash(only ? 'shortFailed' : 'fitFailed');
    }
  };

  const copyLabel = (which: 'short' | 'fit') => {
    if (copied === which) return t('fleets.readiness.copied');
    if (copied === `${which}Failed`) return t('fleets.readiness.copyFailed');
    return t(which === 'short' ? 'fleets.readiness.copyShort' : 'fleets.readiness.copyFit');
  };

  const columns: DataTableColumn<ShoppingRow>[] = [
    {
      id: 'item',
      header: t('fleets.readiness.item'),
      stickyStart: true,
      stickyStartOnPanel: true,
      sortValue: (r) => catalog!.typeName(r.typeId),
      render: (r) => (
        <span className="break-words">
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
      header: t(`fleets.readiness.${isPhone && key !== 'missing' ? `${key}Short` : key}`),
      align: 'right' as const,
      sortValue: (r: ShoppingRow) => r[key],
      render: (r: ShoppingRow) =>
        key === 'missing' && r.missing > 0 ? (
          <span className="font-semibold text-warning">{formatCount(r.missing)}</span>
        ) : (
          formatCount(r[key])
        ),
    })),
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={t('fleets.readiness.listTitle')}
      footer={
        <DialogFooter>
          <Button onClick={() => void copy(null)}>{copyLabel('fit')}</Button>
          <Button
            variant="primary"
            aria-disabled={short.length === 0 || undefined}
            onClick={() => {
              if (short.length > 0) void copy(short);
            }}
          >
            {copyLabel('short')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-3 p-4">
        <StationPicker
          id={`${id}-station`}
          structureCharacterId={characterId}
          label={t('fleets.readiness.station')}
          placeholder={t('fleets.readiness.stationPlaceholder')}
          optionsLabel={t('fleets.readiness.stationOptions')}
          picked={place}
          onPick={setPlace}
        />
        <p className="text-xs text-text-dim">{t('fleets.readiness.counts')}</p>
        {problem && (
          <div className="flex flex-wrap items-center gap-2">
            <InlineError>{t(`fleets.readiness.problem.${problem}`)}</InlineError>
            {problem === 'scope' && (
              <NeedsConnection>
                <Button
                  size="sm"
                  onClick={() => void beginEveLogin({ source: 'permission_prompt', characterId })}
                >
                  {t('fleets.readiness.grant')}
                </Button>
              </NeedsConnection>
            )}
            {problem !== 'fit' && problem !== 'scope' && (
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
                defaultSort={{ columnId: 'missing', direction: 'desc' }}
                rows={rows}
                rowKey={(r) => r.typeId}
                responsive="table"
                phoneColumnGroups={[{ id: 'all', label: t('fleets.readiness.listTitle') }]}
              />
            )}
          </>
        )}
        <LiveStatus>
          {copied &&
            t(
              copied.endsWith('Failed') ? 'fleets.readiness.copyFailed' : 'fleets.readiness.copied'
            )}
        </LiveStatus>
      </div>
    </Modal>
  );
}
