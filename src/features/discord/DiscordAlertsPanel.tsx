import { useCallback, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  LoadFailedState,
  NeedsConnection,
  Panel,
  Spinner,
} from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Disclosure } from '@/components/ui/Disclosure';
import { InlineError } from '@/components/ui/InlineError';
import { Well } from '@/components/ui/Well';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { loadGrantedScopes } from '@/app/grantedScopes';
import { isSyncConfigured } from '@/app/syncStatus';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { eventEntry } from '@/features/notifications/eventEntries';
import { eventApplicability } from '@/features/notifications/eventApplicability';
import { DM_EVENT_IDS } from '@/features/notifications/discordDmState';
import { eventLabelKey, type NotificationEventId } from '@/features/notifications/events';
import { notificationTopics, type TopicId } from '@/features/notifications/topics';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { DiscordCommand } from './DiscordCommandList';
import { addDiscordAppUrl, discordAlertsBackend } from './discordAlertsClient';

export function DiscordAlertsPanel() {
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  if (!isSyncConfigured() || activeCharacterId === null) return null;
  return <DiscordAlerts key={activeCharacterId} characterId={activeCharacterId} />;
}

export function AddDiscordAppLink() {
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
        <NotLinked characterId={characterId} onLinked={load.retry} />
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

function NotLinked({ characterId, onLinked }: { characterId: number; onLinked: () => void }) {
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<'notYet' | 'failed' | null>(null);

  async function check() {
    setChecking(true);
    setMessage(null);
    try {
      const state = await discordAlertsBackend().read(characterId);
      if (state.linked) onLinked();
      else setMessage('notYet');
    } catch {
      setMessage('failed');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 text-sm">
      <p className="text-text-dim">
        <Trans i18nKey="discord.alerts.howTo" components={{ cmd: <DiscordCommand /> }} />
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <AddDiscordAppLink />
        <Button size="sm" loading={checking} onClick={() => void check()}>
          {t('discord.alerts.linkedAlready')}
        </Button>
      </div>
      {message === 'notYet' && <p role="status">{t('discord.alerts.notLinkedYet')}</p>}
      {message === 'failed' && <InlineError>{t('discord.alerts.unavailable')}</InlineError>}
    </div>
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
  const phone = useIsPhone();
  const corpAccess = useCorpAccess();
  const capabilities = corpAccess.state === 'ready' ? corpAccess.capabilities : undefined;
  const [events, setEvents] = useState<ReadonlySet<NotificationEventId>>(
    () => new Set(DM_EVENT_IDS.filter((id) => initialEvents.includes(id)))
  );
  const [openTopics, setOpenTopics] = useState<ReadonlySet<TopicId>>(new Set());
  const [refused, setRefused] = useState(initialRefused);
  const [busy, setBusy] = useState<'test' | 'unlink' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; key: string } | null>(null);
  const saved = useRef(events);
  const latest = useRef(events);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const available = DM_EVENT_IDS.filter(
    (id) => eventApplicability(id, scopes, capabilities).rowEnabled
  );

  async function run(kind: 'test' | 'unlink', work: () => Promise<void>, failed: string) {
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
    const next = new Set(latest.current);
    if (!next.delete(eventId)) next.add(eventId);
    latest.current = next;
    setEvents(next);
    setMessage(null);
    queue.current = queue.current.then(async () => {
      try {
        await discordAlertsBackend().save(characterId, next);
        saved.current = next;
      } catch {
        if (latest.current !== next) return;
        latest.current = saved.current;
        setEvents(saved.current);
        setMessage({ tone: 'error', key: 'discord.alerts.saveFailed' });
      }
    });
  }

  const test = () =>
    run(
      'test',
      async () => {
        const { delivered } = await discordAlertsBackend().test(characterId);
        setRefused(!delivered);
        setMessage({
          tone: 'ok',
          key: delivered ? 'discord.alerts.testSent' : 'discord.alerts.stillRefused',
        });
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

  const boxes = (ids: readonly NotificationEventId[]) =>
    ids.map((eventId) => (
      <label
        key={eventId}
        className={cx('flex items-center gap-2 py-0.5 text-xs', tappableRowClassName)}
      >
        <Checkbox checked={events.has(eventId)} onChange={() => toggle(eventId)} />
        {t(eventLabelKey(eventId))}
      </label>
    ));

  const topics = notificationTopics(available);
  const scheduled = [...events].some((id) => eventEntry(id).projection !== null);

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
        <Well tone="warning" className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-64">{t('discord.alerts.refused')}</p>
          <AddDiscordAppLink />
        </Well>
      )}
      {message?.tone === 'error' && <InlineError>{t(message.key)}</InlineError>}
      {message?.tone === 'ok' && <p role="status">{t(message.key)}</p>}
      {phone ? (
        <div>
          {topics.map((topic) => (
            <Disclosure
              key={topic.id}
              label={t(`settings.notifications.group.${topic.id}`)}
              trailing={`${topic.eventIds.filter((id) => events.has(id)).length}/${topic.eventIds.length}`}
              expanded={openTopics.has(topic.id)}
              onToggle={() => setOpenTopics((held) => toggled(held, topic.id))}
            >
              {boxes(topic.eventIds)}
            </Disclosure>
          ))}
        </div>
      ) : (
        <div className="columns-2 gap-6 lg:columns-3">
          {topics.map((topic) => (
            <fieldset key={topic.id} className="mb-3 break-inside-avoid">
              <legend className={cx(eyebrowClassName, 'pb-1')}>
                {t(`settings.notifications.group.${topic.id}`)}
              </legend>
              {boxes(topic.eventIds)}
            </fieldset>
          ))}
        </div>
      )}
      <div className="text-xs text-text-dim">
        {scheduled && <p>{t('discord.alerts.hintScheduled')}</p>}
        {events.has('priceZoneEntered') && <p>{t('discord.alerts.hintZone')}</p>}
      </div>
    </div>
  );
}

function toggled(held: ReadonlySet<TopicId>, id: TopicId): ReadonlySet<TopicId> {
  const next = new Set(held);
  if (!next.delete(id)) next.add(id);
  return next;
}
