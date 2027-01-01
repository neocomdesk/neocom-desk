import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { HELP_TABS } from '@/app/pageTabs';
import { Fields, InfoTooltip, Panel } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { gripHitAreaClassName, inlineLinkClassName } from '@/components/ui/controlStyles';
import { NeedsLoginAction } from '@/features/character/NeedsLoginAction';
import { useCharacters } from '@/features/character/useCharacters';
import { cx } from '@/lib/cx';
import { tabPath } from '@/lib/pageTabs';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useNeedsLogin } from '@/stores/authFailure';
import { useSyncChoice } from '@/stores/syncChoice';
import { syncAllCharacters } from '@/sync';
import type { SyncChoiceKey } from '@/sync/syncChoice';
import { charactersAwaitingDeletion, writeSyncChoice } from '@/sync/syncChoiceStore';
import { CheckboxField, SettingsHint, SettingsPanelLoading } from './settingsFields';
import { SyncExceptionsPanel } from './SyncExceptionsPanel';
import { SYNC_GROUP_LABEL_KEYS, SYNC_GROUP_ORDER } from './syncGroupLabelKeys';

const LINK = cx(inlineLinkClassName, 'whitespace-nowrap');

async function choose(key: SyncChoiceKey, off: boolean): Promise<void> {
  await writeSyncChoice(key, off);
  void syncAllCharacters().catch(() => {});
}

function WaitingToDelete() {
  const { t } = useTranslation();
  const waiting = useLiveQuery(charactersAwaitingDeletion);
  const needsLogin = useNeedsLogin((state) => state.value);
  useHydratedStore(useNeedsLogin);
  const characters = useCharacters().filter((c) => waiting?.includes(c.characterId));
  if (characters.length === 0) return null;
  return (
    <Panel
      title={
        <span className="inline-flex items-center gap-1.5">
          {t('settings.sync.waitingTitle')}
          <InfoTooltip
            label={t('settings.sync.waitingInfoName')}
            content={t('settings.sync.waitingInfo')}
          />
        </span>
      }
    >
      <ul className="divide-y divide-line text-sm">
        {characters.map(({ characterId, name }) => (
          <li key={characterId} className="flex min-h-9 items-center justify-between gap-3 py-1">
            <span className="min-w-0 truncate">{name}</span>
            {needsLogin.includes(characterId) ? (
              <NeedsLoginAction
                characterId={characterId}
                name={name}
                label={t('settings.sync.loginToDelete')}
              />
            ) : (
              <span className="shrink-0 text-xs text-text-dim">
                {t('settings.sync.waitingNext')}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function SyncPrivacyPanel() {
  const { t } = useTranslation();
  const choice = useSyncChoice();
  const [asking, setAsking] = useState<SyncChoiceKey | null>(null);
  const [exceptionsOpen, setExceptionsOpen] = useState(false);

  if (!choice) return <SettingsPanelLoading title={t('settings.sync.syncTitle')} />;

  const isOff = (key: SyncChoiceKey) => choice[key]?.off ?? false;
  const allOff = isOff('all');
  const toggle = (key: SyncChoiceKey) => {
    setExceptionsOpen(false);
    if (isOff(key)) void choose(key, false);
    else setAsking(key);
  };
  const exceptions = (
    <button type="button" className={LINK} onClick={() => setExceptionsOpen(true)} />
  );

  return (
    <>
      <Panel title={t('settings.sync.syncTitle')}>
        <div className="space-y-4">
          <SettingsHint>
            <Trans
              i18nKey="settings.sync.intro"
              components={{
                faq: <Link to={`${tabPath(HELP_TABS, 'faq')}#synced`} className={LINK} />,
                exceptions,
              }}
            />
          </SettingsHint>
          <Fields variant="form">
            <CheckboxField
              id="settings-sync-all"
              label={t('settings.sync.allLabel')}
              checked={!allOff}
              onChange={() => toggle('all')}
            />
          </Fields>
          <fieldset
            disabled={allOff}
            className={cx(
              'min-w-0 border-t border-line pt-4',
              allOff && 'opacity-50 [&_input]:disabled:opacity-100'
            )}
          >
            <legend className="sr-only">{t('settings.sync.groupsLegend')}</legend>
            <Fields variant="form">
              {SYNC_GROUP_ORDER.map((group) => (
                <CheckboxField
                  key={group}
                  id={`settings-sync-${group}`}
                  label={t(SYNC_GROUP_LABEL_KEYS[group])}
                  checked={!isOff(group)}
                  onChange={() => toggle(group)}
                />
              ))}
            </Fields>
          </fieldset>
        </div>
      </Panel>
      <WaitingToDelete />
      <ConfirmDialog
        open={asking !== null}
        title={
          asking === null || asking === 'all'
            ? t('settings.sync.confirmAllTitle')
            : t('settings.sync.confirmTitle', { group: t(SYNC_GROUP_LABEL_KEYS[asking]) })
        }
        body={t('settings.sync.confirmBody')}
        actionLabel={t('settings.sync.confirmAction')}
        onConfirm={async () => {
          if (asking) await choose(asking, true);
        }}
        onClose={() => {
          setExceptionsOpen(false);
          setAsking(null);
        }}
      >
        <p className="mt-2 text-xs text-text-dim">
          <button
            type="button"
            className={cx(LINK, gripHitAreaClassName)}
            onClick={() => setExceptionsOpen(true)}
          >
            {t('settings.sync.seeExceptions')}
          </button>
        </p>
        {asking !== null && (
          <SyncExceptionsPanel open={exceptionsOpen} onClose={() => setExceptionsOpen(false)} />
        )}
      </ConfirmDialog>
      {asking === null && (
        <SyncExceptionsPanel open={exceptionsOpen} onClose={() => setExceptionsOpen(false)} />
      )}
    </>
  );
}
