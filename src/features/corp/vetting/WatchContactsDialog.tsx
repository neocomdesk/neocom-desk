import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  EmptyState,
  LoadFailedState,
  Modal,
  SearchInput,
  Spinner,
  Tooltip,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { LiveNote } from '@/components/ui/LiveStatus';
import { VETTING_WATCHLIST_MAX, type VettingSettings } from '@/engine/vetting';
import { callableErrorReason } from '@/lib/callableError';
import { cx } from '@/lib/cx';
import { toggleInSet } from '@/lib/sets';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import type { VettingSettingsPatch } from './vettingBackend';
import { vettingErrorKey } from './vettingView';
import { addWatchContacts, loadRedContacts, type WatchContactsAdded } from './watchContacts';

const k = (key: string) => `vetting.settings.watchlist.contacts.${key}`;

interface WatchContactsDialogProps {
  characterId: number;
  lists: 'both' | 'corporation' | 'alliance';
  watchlist: VettingSettings['watchlist'];
  onSave: (patch: VettingSettingsPatch) => Promise<VettingSettings>;
  onAdded: (result: WatchContactsAdded) => void;
  onClose: () => void;
}

export function WatchContactsDialog({
  characterId,
  lists,
  watchlist,
  onSave,
  onAdded,
  onClose,
}: WatchContactsDialogProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loader = useCallback(() => loadRedContacts(characterId), [characterId]);
  const load = useKeyedLoad(String(characterId), loader);

  const held = new Set(watchlist.map((entry) => entry.id));
  const contacts = (load.data ?? []).filter((entry) => !held.has(entry.id));
  const wanted = query.trim().toLowerCase();
  const shown = contacts.filter((entry) => entry.name.toLowerCase().includes(wanted));
  const picked = contacts.filter((entry) => ticked.has(entry.id));
  const room = Math.max(0, VETTING_WATCHLIST_MAX - watchlist.length);
  const fitting = Math.min(picked.length, room);
  const over = picked.length - fitting;

  const add = async () => {
    if (busy || fitting === 0) return;
    setBusy(true);
    setError(null);
    try {
      onAdded(
        await addWatchContacts(
          picked.map((entry) => entry.id),
          room,
          onSave
        )
      );
      onClose();
    } catch (err) {
      setError(t(vettingErrorKey(callableErrorReason(err))));
      setBusy(false);
    }
  };

  const body =
    load.status === 'failed' ? (
      <LoadFailedState onRetry={load.retry} />
    ) : load.status !== 'ready' ? (
      <Spinner block="panel" label={t('common.loading')} />
    ) : contacts.length === 0 ? (
      <EmptyState title={t(k('emptyTitle'))} />
    ) : (
      <div className="space-y-3 text-sm">
        <p className="text-text-dim">{t(k(`intro.${lists}`))}</p>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            className="min-w-40 flex-1 max-sm:basis-full"
            value={query}
            placeholder={t(k('search'))}
            aria-label={t(k('search'))}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Button
            onClick={() => setTicked(new Set([...ticked, ...shown.map((entry) => entry.id)]))}
          >
            {t(k('selectAll'))}
          </Button>
          <Button
            onClick={() => {
              const hidden = new Set(ticked);
              for (const entry of shown) hidden.delete(entry.id);
              setTicked(hidden);
            }}
          >
            {t(k('selectNone'))}
          </Button>
        </div>
        {shown.length === 0 ? (
          <LiveNote className="text-text-dim">{t(k('noMatches'))}</LiveNote>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {shown.map((entry) => (
              <li key={entry.id}>
                <label
                  className={cx(
                    tappableRowClassName,
                    'flex cursor-pointer items-center gap-3 py-1.5 hover:bg-panel-2'
                  )}
                >
                  <Checkbox
                    checked={ticked.has(entry.id)}
                    onChange={() => setTicked(toggleInSet(ticked, entry.id))}
                  />
                  <span className="min-w-0 flex-1 break-words">{entry.name}</span>{' '}
                  <span className="shrink-0 text-text-dim">
                    {t(`vetting.settings.watchlist.category.${entry.category}`)}
                  </span>{' '}
                  <span className="w-10 shrink-0 text-right tabular-nums">{entry.standing}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    );

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={t(k('open'))}
      placement={phone ? 'sheet-full' : 'detail'}
      dismissOnOutsidePress={false}
      footer={
        contacts.length > 0 ? (
          <div className="space-y-2">
            {error && <InlineError>{error}</InlineError>}
            {over > 0 && (
              <LiveNote className="text-sm text-warning">
                {t(k('overCap'), { room, over })}
              </LiveNote>
            )}
            <DialogFooter>
              <Button aria-disabled={busy || undefined} onClick={busy ? undefined : onClose}>
                {t('common.cancel')}
              </Button>
              <Tooltip content={picked.length === 0 ? t('common.nothingSelected') : null}>
                <Button
                  variant="primary"
                  loading={busy}
                  aria-disabled={fitting === 0 || undefined}
                  onClick={() => void add()}
                >
                  {fitting === 0
                    ? t('vetting.settings.watchlist.add')
                    : t(k('add'), { n: fitting })}
                </Button>
              </Tooltip>
            </DialogFooter>
          </div>
        ) : undefined
      }
    >
      {body}
    </Modal>
  );
}
