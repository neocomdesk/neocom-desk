import { useCallback, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button, LoadFailedState, NeedsConnection, Panel, Spinner } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { InlineError } from '@/components/ui/InlineError';
import { Well } from '@/components/ui/Well';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { loadGrantedScopes } from '@/app/grantedScopes';
import { isSyncConfigured } from '@/app/syncStatus';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { eventApplicability } from '@/features/notifications/eventApplicability';
import { DM_EVENT_IDS } from '@/features/notifications/discordDmState';
import type { NotificationEventId } from '@/features/notifications/events';
import { toggleInSet } from '@/lib/sets';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { DiscordAlertsState, MyDiscordLink } from '../../../functions/src/discordInstallModel';
import { DiscordAlertChoices } from './DiscordAlertChoices';
import { DiscordCommand } from './DiscordCommandList';
import { DiscordServerList } from './DiscordServerList';
import { DiscordUnlinkDialog } from './DiscordUnlinkDialog';
import { addDiscordAppUrl, discordAlertsBackend } from './discordAlertsClient';
import { discordLinkBackend, guildLabel } from './discordLinkClient';

export function DiscordPanel() {
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  if (!isSyncConfigured() || activeCharacterId === null) return null;
  return <DiscordCharacterPanel key={activeCharacterId} characterId={activeCharacterId} />;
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

export function DiscordCharacterPanel({ characterId }: { characterId: number }) {
  const { t } = useTranslation();
  const [generation, setGeneration] = useState(0);
  const load = useKeyedLoad(
    `${characterId}:${generation}`,
    useCallback(async () => {
      const [state, links, scopes] = await Promise.all([
        discordAlertsBackend().read(characterId),
        discordLinkBackend().listMine(characterId),
        loadGrantedScopes(characterId),
      ]);
      return { state, links, scopes };
    }, [characterId])
  );
  return (
    <Panel title={t('discord.panel.title')}>
      {(load.status === 'loading' || load.status === 'idle') && (
        <Spinner block="panel" label={t('discord.alerts.loading')} />
      )}
      {load.status === 'failed' && (
        <LoadFailedState hint={t('discord.alerts.unavailable')} onRetry={load.retry} />
      )}
      {load.status === 'ready' && (
        <DiscordAccount
          characterId={characterId}
          {...load.data}
          onChanged={() => setGeneration((held) => held + 1)}
        />
      )}
    </Panel>
  );
}

interface AccountProps {
  characterId: number;
  state: DiscordAlertsState;
  links: readonly MyDiscordLink[];
  scopes: ReadonlySet<string>;
  onChanged: () => void;
}

function DiscordAccount({ characterId, state, links, scopes, onChanged }: AccountProps) {
  const { t } = useTranslation();
  const corpAccess = useCorpAccess();
  const capabilities = corpAccess.state === 'ready' ? corpAccess.capabilities : undefined;
  const [events, setEvents] = useState<ReadonlySet<NotificationEventId>>(
    () => new Set(DM_EVENT_IDS.filter((id) => state.events.includes(id)))
  );
  const [refused, setRefused] = useState(state.refused);
  const [testing, setTesting] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; key: string } | null>(null);
  const saved = useRef(events);
  const latest = useRef(events);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const { recipient, accounts } = state;
  const available = DM_EVENT_IDS.filter(
    (id) => eventApplicability(id, scopes, capabilities).rowEnabled
  );
  const personal = recipient?.personal === true;
  const alerts = personal ? 'link' : state.stored || events.size > 0 ? 'choices' : null;
  const via = accounts.find((account) => account.receives);
  const viaName = links.find((link) => link.guildId === via?.guildId)?.guildName ?? '';

  function toggle(eventId: NotificationEventId) {
    const next = toggleInSet(latest.current, eventId);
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

  async function test() {
    setTesting(true);
    setMessage(null);
    try {
      const { delivered } = await discordAlertsBackend().test(characterId);
      setRefused(!delivered);
      setMessage({
        tone: 'ok',
        key: delivered ? 'discord.alerts.testSent' : 'discord.alerts.stillRefused',
      });
    } catch {
      setMessage({ tone: 'error', key: 'discord.alerts.testFailed' });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-48">
          {recipient ? (
            <p>
              {t(personal ? 'discord.panel.viaLink' : 'discord.panel.viaServer', {
                name: recipient.name || t('discord.panel.yourAccount'),
                guildName: guildLabel(viaName, t),
              })}
            </p>
          ) : (
            <p className="text-text-dim">
              <Trans
                i18nKey={accounts.length > 0 ? 'discord.panel.mismatch' : 'discord.alerts.howTo'}
                components={{ cmd: <DiscordCommand /> }}
              />
              {accounts.length === 0 && links.length === 0 && ` ${t('discord.panel.orServer')}`}
            </p>
          )}
        </div>
        {recipient && (
          <NeedsConnection>
            <Button size="sm" loading={testing} onClick={() => void test()}>
              {t('discord.alerts.test')}
            </Button>
          </NeedsConnection>
        )}
        {(alerts !== null || links.length > 0) && (
          <NeedsConnection>
            <Button size="sm" onClick={() => setUnlinking(true)}>
              {t('discord.alerts.unlink')}
            </Button>
          </NeedsConnection>
        )}
      </div>
      {!recipient && <LinkSteps characterId={characterId} onLinked={onChanged} />}
      {message?.tone === 'error' && <InlineError>{t(message.key)}</InlineError>}
      {message?.tone === 'ok' && <p role="status">{t(message.key)}</p>}
      {links.length > 0 && (
        <section className="space-y-1">
          <h3 className={eyebrowClassName}>{t('discord.panel.servers')}</h3>
          <DiscordServerList characterId={characterId} links={links} accounts={accounts} />
        </section>
      )}
      {recipient && (
        <section className="space-y-2">
          <h3 className={eyebrowClassName}>{t('discord.panel.alerts')}</h3>
          {refused && (
            <Well tone="warning" className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 basis-64">{t('discord.alerts.refused')}</p>
              <AddDiscordAppLink />
            </Well>
          )}
          <DiscordAlertChoices available={available} events={events} onToggle={toggle} />
        </section>
      )}
      {unlinking && (
        <DiscordUnlinkDialog
          characterId={characterId}
          alerts={alerts}
          links={links}
          onClose={() => setUnlinking(false)}
          onRemoved={onChanged}
        />
      )}
    </div>
  );
}

function LinkSteps({ characterId, onLinked }: { characterId: number; onLinked: () => void }) {
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<'notYet' | 'failed' | null>(null);

  async function check() {
    setChecking(true);
    setMessage(null);
    try {
      const state = await discordAlertsBackend().read(characterId);
      if (state.recipient) onLinked();
      else setMessage('notYet');
    } catch {
      setMessage('failed');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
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
