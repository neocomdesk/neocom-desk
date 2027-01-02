import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  LoadFailedState,
  NeedsConnection,
  Panel,
  Spinner,
} from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { InlineError } from '@/components/ui/InlineError';
import { Well } from '@/components/ui/Well';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { loadGrantedScopes } from '@/app/grantedScopes';
import { isSyncConfigured } from '@/app/syncStatus';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { eventApplicability } from '@/features/notifications/eventApplicability';
import { DM_EVENT_IDS } from '@/features/notifications/discordDmState';
import { eventLabelKey, type NotificationEventId } from '@/features/notifications/events';
import { notificationTopics } from '@/features/notifications/topics';
import { cx } from '@/lib/cx';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { addDiscordAppUrl, discordAlertsBackend } from './discordAlertsClient';

export function DiscordAlertsPanel() {
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  if (!isSyncConfigured() || activeCharacterId === null) return null;
  return <DiscordAlerts key={activeCharacterId} characterId={activeCharacterId} />;
}

function AddAppLink() {
  const { t } = useTranslation();
  const url = addDiscordAppUrl();
  if (!url) return null;
  return (
    <ExternalLink
      href={url}
      variant="bare"
      className={buttonClassName({ variant: 'primary', size: 'sm' })}
    >
      {t('discord.alerts.add')}
    </ExternalLink>
  );
}

export function DiscordAlerts({ characterId }: { characterId: number }) {
  const { t } = useTranslation();
  const load = useKeyedLoad(
    String(characterId),
    useCallback(async () => {
      const [state, scopes] = await Promise.all([
        discordAlertsBackend().read(characterId),
        loadGrantedScopes(characterId),
      ]);
      return { state, scopes };
    }, [characterId])
  );
  return (
    <Panel title={t('discord.alerts.title')}>
      {(load.status === 'loading' || load.status === 'idle') && (
        <Spinner block="panel" label={t('discord.alerts.loading')} />
      )}
      {load.status === 'failed' && (
        <LoadFailedState hint={t('discord.alerts.unavailable')} onRetry={load.retry} />
      )}
      {load.status === 'ready' && !load.data.state.linked && (
        <div className="flex flex-col items-start gap-2 text-sm">
          <p className="text-text-dim">{t('discord.alerts.howTo')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <AddAppLink />
            <Button size="sm" onClick={load.retry}>
              {t('discord.alerts.linkedAlready')}
            </Button>
          </div>
        </div>
      )}
      {load.status === 'ready' && load.data.state.linked && (
        <LinkedAlerts
          characterId={characterId}
          discordName={load.data.state.discordName}
          initialEvents={load.data.state.events}
          initialRefused={load.data.state.refused}
          scopes={load.data.scopes}
          onUnlinked={load.retry}
        />
      )}
    </Panel>
  );
}

interface LinkedAlertsProps {
  characterId: number;
  discordName: string;
  initialEvents: readonly string[];
  initialRefused: boolean;
  scopes: ReadonlySet<string>;
  onUnlinked: () => void;
}

function LinkedAlerts({
  characterId,
  discordName,
  initialEvents,
  initialRefused,
  scopes,
  onUnlinked,
}: LinkedAlertsProps) {
  const { t } = useTranslation();
  const corpAccess = useCorpAccess();
  const capabilities = corpAccess.state === 'ready' ? corpAccess.capabilities : undefined;
  const [events, setEvents] = useState<ReadonlySet<NotificationEventId>>(
    () => new Set(DM_EVENT_IDS.filter((id) => initialEvents.includes(id)))
  );
  const [refused, setRefused] = useState(initialRefused);
  const [busy, setBusy] = useState<'save' | 'test' | 'unlink' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; key: string } | null>(null);

  const available = DM_EVENT_IDS.filter(
    (id) => eventApplicability(id, scopes, capabilities).rowEnabled
  );

  async function run(kind: 'save' | 'test' | 'unlink', work: () => Promise<void>, failed: string) {
    setBusy(kind);
    setMessage(null);
    try {
      await work();
    } catch {
      setMessage({ tone: 'error', key: failed });
    } finally {
      setBusy(null);
    }
  }

  function toggle(eventId: NotificationEventId) {
    const next = new Set(events);
    if (!next.delete(eventId)) next.add(eventId);
    setEvents(next);
    void run(
      'save',
      () =>
        discordAlertsBackend()
          .save(characterId, next)
          .catch((err: unknown) => {
            setEvents(events);
            throw err;
          }),
      'discord.alerts.saveFailed'
    );
  }

  const test = () =>
    run(
      'test',
      async () => {
        const { delivered } = await discordAlertsBackend().test(characterId);
        setRefused(!delivered);
        if (delivered) setMessage({ tone: 'ok', key: 'discord.alerts.testSent' });
      },
      'discord.alerts.testFailed'
    );

  const unlink = () =>
    run(
      'unlink',
      async () => {
        await discordAlertsBackend().unlink(characterId);
        onUnlinked();
      },
      'discord.alerts.unlinkFailed'
    );

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 basis-48">
          {t('discord.alerts.sentTo', { discordName })}
        </span>
        <NeedsConnection>
          <Button size="sm" loading={busy === 'test'} onClick={() => void test()}>
            {t('discord.alerts.test')}
          </Button>
        </NeedsConnection>
        <NeedsConnection>
          <Button size="sm" loading={busy === 'unlink'} onClick={() => void unlink()}>
            {t('discord.alerts.unlink')}
          </Button>
        </NeedsConnection>
      </div>
      {refused && (
        <Well tone="warning" className="flex flex-col items-start gap-2">
          <p>{t('discord.alerts.refused')}</p>
          <AddAppLink />
        </Well>
      )}
      {message?.tone === 'error' && <InlineError>{t(message.key)}</InlineError>}
      {message?.tone === 'ok' && <p role="status">{t(message.key)}</p>}
      <div className="columns-1 gap-6 sm:columns-2 lg:columns-3">
        {notificationTopics(available).map((topic) => (
          <fieldset key={topic.id} className="mb-3 break-inside-avoid">
            <legend className={cx(eyebrowClassName, 'pb-1')}>
              {t(`settings.notifications.group.${topic.id}`)}
            </legend>
            {topic.eventIds.map((eventId) => (
              <label
                key={eventId}
                className={cx('flex items-center gap-2 py-0.5 text-xs', tappableRowClassName)}
              >
                <Checkbox
                  checked={events.has(eventId)}
                  disabled={busy === 'save'}
                  onChange={() => toggle(eventId)}
                />
                {t(eventLabelKey(eventId))}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <p className="text-xs text-text-dim">{t('discord.alerts.hint')}</p>
    </div>
  );
}
