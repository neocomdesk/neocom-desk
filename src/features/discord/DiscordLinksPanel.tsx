import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  EmptyState,
  LoadFailedState,
  NeedsConnection,
  Panel,
  Spinner,
} from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { InlineError } from '@/components/ui/InlineError';
import { isSyncConfigured } from '@/app/syncStatus';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { discordLinkBackend, type MyDiscordLink } from './discordLinkClient';

export function DiscordLinksPanel() {
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  if (!isSyncConfigured() || activeCharacterId === null) return null;
  return <DiscordLinksList characterId={activeCharacterId} />;
}

export function DiscordLinksList({ characterId }: { characterId: number }) {
  const { t } = useTranslation();
  const load = useKeyedLoad(
    String(characterId),
    useCallback(() => discordLinkBackend().listMine(characterId), [characterId])
  );
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [working, setWorking] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  async function unlink(link: MyDiscordLink) {
    setWorking(link.guildId);
    setFailed(null);
    try {
      await discordLinkBackend().unlink(characterId, link.guildId);
      setRemoved((prev) => new Set(prev).add(`${characterId}:${link.guildId}`));
    } catch {
      setFailed(link.guildId);
    } finally {
      setWorking(null);
    }
  }

  const links =
    load.status === 'ready'
      ? load.data.filter((link) => !removed.has(`${characterId}:${link.guildId}`))
      : [];

  return (
    <Panel title={t('discord.links.title')}>
      {(load.status === 'loading' || load.status === 'idle') && (
        <Spinner label={t('discord.links.loading')} />
      )}
      {load.status === 'failed' && (
        <LoadFailedState hint={t('discord.links.unavailable')} onRetry={load.retry} />
      )}
      {load.status === 'ready' && links.length === 0 && (
        <EmptyState variant="inline" title={t('discord.links.empty')} />
      )}
      {links.length > 0 && (
        <DividedList as="ul">
          {links.map((link) => (
            <li
              key={link.guildId}
              className="flex flex-wrap items-center gap-2 px-2 py-1.5 text-sm"
            >
              <span className="min-w-0 flex-1 truncate">
                {link.guildName || t('discord.link.unnamedServer')}
              </span>
              <span className="text-xs text-text-dim">{t(`discord.links.role.${link.role}`)}</span>
              <NeedsConnection>
                <Button
                  size="sm"
                  loading={working === link.guildId}
                  aria-disabled={(working !== null && working !== link.guildId) || undefined}
                  aria-label={t('discord.links.unlinkNamed', {
                    guildName: link.guildName || t('discord.link.unnamedServer'),
                  })}
                  onClick={() => void unlink(link)}
                >
                  {t('discord.links.unlink')}
                </Button>
              </NeedsConnection>
              {failed === link.guildId && (
                <InlineError className="w-full">{t('discord.links.unlinkFailed')}</InlineError>
              )}
            </li>
          ))}
        </DividedList>
      )}
    </Panel>
  );
}
