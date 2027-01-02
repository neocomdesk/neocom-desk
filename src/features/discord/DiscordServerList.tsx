import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { InlineError } from '@/components/ui/InlineError';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import {
  DM_KINDS,
  type DiscordAlertsState,
  type DmKind,
  type DmOff,
  type MyDiscordLink,
} from '../../../functions/src/discordInstallModel';
import { discordLinkBackend, guildLabel } from './discordLinkClient';

export function DiscordServerList({
  characterId,
  links,
  accounts,
}: {
  characterId: number;
  links: readonly MyDiscordLink[];
  accounts: DiscordAlertsState['accounts'];
}) {
  const { t } = useTranslation();
  const [dmOffByGuild, setDmOffByGuild] = useState<Readonly<Record<string, DmOff>>>({});
  const [dmFailed, setDmFailed] = useState<string | null>(null);
  const differs = accounts.some((account) => !account.receives);

  async function toggleDm(link: MyDiscordLink, kind: DmKind) {
    const off = !(dmOffByGuild[link.guildId] ?? link.dmOff)[kind];
    const put = (value: boolean) =>
      setDmOffByGuild((prev) => ({
        ...prev,
        [link.guildId]: { ...(prev[link.guildId] ?? link.dmOff), [kind]: value },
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

  return (
    <>
      <DividedList as="ul">
        {links.map((link) => {
          const guildName = guildLabel(link.guildName, t);
          const account = accounts.find((a) => a.guildId === link.guildId);
          return (
            <li
              key={link.guildId}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-1.5"
            >
              <span className="min-w-0 truncate">{guildName}</span>
              <span className="text-xs text-text-dim">{t(`discord.links.role.${link.role}`)}</span>
              {differs && account && (
                <span className="text-xs text-text-dim">
                  {t('discord.panel.account', {
                    name: account.name || t('discord.panel.yourAccount'),
                  })}
                </span>
              )}
              <fieldset className="flex w-full flex-wrap items-center gap-x-4 lg:ml-auto lg:w-auto">
                <legend className="sr-only">{t('discord.links.dmLegend', { guildName })}</legend>
                {DM_KINDS.map((kind) => (
                  <label
                    key={kind}
                    className={cx(
                      'flex items-center gap-2 text-xs text-text',
                      tappableRowClassName
                    )}
                  >
                    <Checkbox
                      checked={!(dmOffByGuild[link.guildId] ?? link.dmOff)[kind]}
                      onChange={() => void toggleDm(link, kind)}
                    />
                    {t(`discord.links.dm.${kind}`)}
                  </label>
                ))}
              </fieldset>
              {dmFailed === link.guildId && (
                <InlineError className="w-full">{t('discord.links.dmFailed')}</InlineError>
              )}
            </li>
          );
        })}
      </DividedList>
      <p className="text-xs text-text-dim">{t('discord.links.dmHint')}</p>
    </>
  );
}
