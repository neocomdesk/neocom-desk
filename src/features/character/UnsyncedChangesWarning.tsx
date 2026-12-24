import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import * as Icon from '@/components/ui/icons';
import { SYNC_GROUP_LABEL_KEYS, SYNC_GROUP_ORDER } from '@/features/settings/syncGroupLabelKeys';
import { formatList } from '@/lib/listFormat';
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
  const [, setTick] = useState(0);
  useEffect(() => subscribeSyncStatus(() => setTick((n) => n + 1)), []);
  if (!syncConfigured || !choice) return null;

  const allOff = choice.all?.off ?? false;
  const lost = LOST_WITH_CHARACTER.filter((group) => choice[group]?.off);
  const warnings: string[] = [];
  if (allOff) {
    warnings.push(t('characters.syncAllOffWarning'));
    if (!online) warnings.push(t('characters.syncOffOffline'));
  } else {
    if (lost.length > 0) {
      const groups = formatList(lost.map((group) => t(SYNC_GROUP_LABEL_KEYS[group])));
      warnings.push(t('characters.syncOffWarning', { groups }));
    }
    if (mayHaveUnsyncedChanges({ characterIds, syncConfigured, online })) {
      warnings.push(t(online ? 'characters.unsyncedPending' : 'characters.unsyncedOffline'));
    }
  }
  if (characterIds.some((id) => awaiting?.includes(id))) {
    warnings.push(t('characters.syncDeletePending'));
  }
  return warnings.map((warning) => (
    <p key={warning} role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-text-dim">
      <Icon.Warn size={Icon.ICON_SIZE.sm} className="mt-0.5 shrink-0 text-warning" aria-hidden />
      <span>{warning}</span>
    </p>
  ));
}
