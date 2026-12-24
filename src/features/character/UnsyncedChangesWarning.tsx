import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import * as Icon from '@/components/ui/icons';
import { SYNC_GROUP_LABEL_KEYS, SYNC_GROUP_ORDER } from '@/features/settings/syncGroupLabelKeys';
import { formatList } from '@/lib/listFormat';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useNeedsLogin } from '@/stores/authFailure';
import { useOnline } from '@/stores/network';
import { useSyncChoice } from '@/stores/syncChoice';
import { charactersAwaitingDeletion } from '@/sync/syncChoiceStore';
import { subscribeSyncStatus } from '@/sync/status';
import { mayHaveUnsyncedChanges } from './unsyncedChanges';

const LOST_WITH_CHARACTER = SYNC_GROUP_ORDER.filter(
  (group) => group !== 'settings' && group !== 'notificationFeed'
);

export function UnsyncedChangesWarning({
  characterIds,
  syncConfigured,
}: {
  characterIds: readonly number[];
  syncConfigured: boolean;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const choice = useSyncChoice();
  const awaiting = useLiveQuery(charactersAwaitingDeletion);
  const needsLogin = useNeedsLogin((state) => state.value);
  useHydratedStore(useNeedsLogin);
  const [, setTick] = useState(0);
  useEffect(() => subscribeSyncStatus(() => setTick((n) => n + 1)), []);
  if (!syncConfigured || !choice) return null;

  const off = SYNC_GROUP_ORDER.filter((group) => choice[group]?.off);
  const lost = LOST_WITH_CHARACTER.filter((group) => choice[group]?.off);
  const allOff = choice.all?.off ?? false;
  const serverCopyStays = characterIds.some(
    (id) => awaiting?.includes(id) && (!online || needsLogin.includes(id))
  );
  const losesData = allOff || lost.length > 0;
  const named = lost.length > 0 ? lost : off;
  const unsynced = !allOff && mayHaveUnsyncedChanges({ characterIds, syncConfigured, online });
  return (
    <>
      {(losesData || serverCopyStays) && (
        <Warning
          title={
            allOff
              ? t('characters.syncAllOffWarning')
              : t('characters.syncOffWarning', {
                  groups: formatList(named.map((group) => t(SYNC_GROUP_LABEL_KEYS[group]))),
                })
          }
        >
          {losesData && <li>{t('characters.syncOffDevice')}</li>}
          {serverCopyStays && <li>{t('characters.syncOffServer')}</li>}
          {allOff && !online && <li>{t('characters.syncOffOffline')}</li>}
          {losesData && <li>{t('characters.syncOffBackup')}</li>}
        </Warning>
      )}
      {unsynced && online && (
        <Warning title={t('characters.unsyncedPending')}>
          <li>{t('characters.unsyncedPendingLost')}</li>
          <li>{t('characters.unsyncedPendingTip')}</li>
        </Warning>
      )}
      {unsynced && !online && (
        <Warning title={t('characters.unsyncedOffline')}>
          <li>{t('characters.unsyncedOfflineLost')}</li>
          <li>{t('characters.syncOffOffline')}</li>
          <li>{t('characters.unsyncedOfflineTip')}</li>
        </Warning>
      )}
    </>
  );
}

function Warning({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-text-dim">
      <Icon.Warn size={Icon.ICON_SIZE.sm} className="mt-0.5 shrink-0 text-warning" aria-hidden />
      <div>
        <p className="font-medium text-text">{title}</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">{children}</ul>
      </div>
    </div>
  );
}
