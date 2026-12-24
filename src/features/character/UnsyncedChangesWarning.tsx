import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import { SYNC_GROUP_LABEL_KEYS } from '@/features/settings/syncGroupLabelKeys';
import { useOnline } from '@/stores/network';
import { useSyncChoice } from '@/stores/syncChoice';
import { SYNC_GROUPS } from '@/sync/syncChoice';
import { subscribeSyncStatus } from '@/sync/status';
import { mayHaveUnsyncedChanges } from './unsyncedChanges';

export function UnsyncedChangesWarning({
  characterIds,
  syncConfigured,
}: {
  characterIds: readonly number[];
  syncConfigured: boolean;
}) {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const choice = useSyncChoice();
  const [, setTick] = useState(0);
  useEffect(() => subscribeSyncStatus(() => setTick((n) => n + 1)), []);
  const allOff = choice?.all?.off ?? false;
  const off = SYNC_GROUPS.filter((group) => choice?.[group]?.off);
  const warnings: string[] = [];
  if (syncConfigured && allOff) {
    warnings.push(t('characters.syncAllOffWarning'));
  } else {
    if (syncConfigured && off.length > 0) {
      const groups = new Intl.ListFormat(i18n.language, {
        style: 'long',
        type: 'conjunction',
      }).format(off.map((group) => t(SYNC_GROUP_LABEL_KEYS[group])));
      warnings.push(t('characters.syncOffWarning', { groups }));
    }
    if (mayHaveUnsyncedChanges({ characterIds, syncConfigured, online })) {
      warnings.push(t(online ? 'characters.unsyncedPending' : 'characters.unsyncedOffline'));
    }
  }
  return warnings.map((warning) => (
    <p key={warning} role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-text-dim">
      <Icon.Warn size={Icon.ICON_SIZE.sm} className="mt-0.5 shrink-0 text-warning" aria-hidden />
      <span>{warning}</span>
    </p>
  ));
}
