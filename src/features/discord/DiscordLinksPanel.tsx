import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  EmptyState,
  LoadFailedState,
  NeedsConnection,
  Panel,
  Spinner,
} from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { InlineError } from '@/components/ui/InlineError';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { isSyncConfigured } from '@/app/syncStatus';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import {
  DM_KINDS,
  type DmKind,
  type DmOff,
  type MyDiscordLink,
} from '../../../functions/src/discordInstallModel';
import { discordLinkBackend, guildLabel } from './discordLinkClient';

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
  const [dmOffByLink, setDmOffByLink] = useState<Readonly<Record<string, DmOff>>>({});
  const [dmFailed, setDmFailed] = useState<string | null>(null);

  const dmKey = (link: MyDiscordLink) => `${characterId}:${link.guildId}`;
  const currentDmOff = (link: MyDiscordLink): DmOff => dmOffByLink[dmKey(link)] ?? link.dmOff;

  async function toggleDm(link: MyDiscordLink, kind: DmKind) {
    const key = dmKey(link);
    const off = !currentDmOff(link)[kind];
    const put = (value: boolean) =>
      setDmOffByLink((prev) => ({
        ...prev,
        [key]: { ...(prev[key] ?? link.dmOff), [kind]: value },
      }));
    setDmFailed(null);
    put(off);
    try {
      await discordLinkBackend().setDmOff(characterId, link.guildId, kind, off);
    } catch {
      put(!off);
      setDmFailed(link.guildId);
    }
  }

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
        <Spinner block="panel" label={t('discord.links.loading')} />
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
              <span className="min-w-0 flex-1 truncate">{guildLabel(link.guildName, t)}</span>
              <span className="text-xs text-text-dim">{t(`discord.links.role.${link.role}`)}</span>
              <NeedsConnection>
                <Button
                  size="sm"
                  loading={working === link.guildId}
                  aria-disabled={(working !== null && working !== link.guildId) || undefined}
                  aria-label={t('discord.links.unlinkNamed', {
                    guildName: guildLabel(link.guildName, t),
                  })}
                  onClick={() => void unlink(link)}
                >
                  {t('discord.links.unlink')}
                </Button>
              </NeedsConnection>
              <fieldset className="flex w-full flex-wrap items-center gap-x-4">
                <legend className="sr-only">
                  {t('discord.links.dmLegend', { guildName: guildLabel(link.guildName, t) })}
                </legend>
                {DM_KINDS.map((kind) => (
                  <label
                    key={kind}
                    className={cx(
                      'flex items-center gap-2 text-xs text-text',
                      tappableRowClassName
                    )}
                  >
                    <Checkbox
                      checked={!currentDmOff(link)[kind]}
                      onChange={() => void toggleDm(link, kind)}
                    />
                    {t(`discord.links.dm.${kind}`)}
                  </label>
                ))}
              </fieldset>
              {failed === link.guildId && (
                <InlineError className="w-full">{t('discord.links.unlinkFailed')}</InlineError>
              )}
              {dmFailed === link.guildId && (
                <InlineError className="w-full">{t('discord.links.dmFailed')}</InlineError>
              )}
            </li>
          ))}
        </DividedList>
      )}
      {links.length > 0 && (
        <p className="px-2 pt-1 text-xs text-text-dim">{t('discord.links.dmHint')}</p>
      )}
    </Panel>
  );
}
