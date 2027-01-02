import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { MyDiscordLink } from '../../../functions/src/discordInstallModel';
import { discordAlertsBackend } from './discordAlertsClient';
import { discordLinkBackend, guildLabel } from './discordLinkClient';

const ALERTS = 'alerts';

export function DiscordUnlinkDialog({
  characterId,
  alerts,
  links,
  onClose,
  onRemoved,
}: {
  characterId: number;
  alerts: 'link' | 'choices' | null;
  links: readonly MyDiscordLink[];
  onClose: () => void;
  onRemoved: () => void;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(alerts ? [ALERTS] : []));
  const nothing = t('discord.panel.nothingChosen');

  const toggle = (id: string) =>
    setChosen((held) => {
      const next = new Set(held);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function remove() {
    if (chosen.size === 0) throw new Error(nothing);
    const servers = links.filter((link) => chosen.has(link.guildId));
    try {
      for (const { guildId } of servers) {
        await discordLinkBackend().unlink(characterId, guildId);
      }
      if (chosen.has(ALERTS)) await discordAlertsBackend().unlink(characterId);
    } finally {
      onRemoved();
    }
  }

  const option = (id: string, label: string) => (
    <label
      key={id}
      className={cx('mt-2 flex items-center gap-2 text-xs text-text', tappableRowClassName)}
    >
      <Checkbox checked={chosen.has(id)} onChange={() => toggle(id)} />
      {label}
    </label>
  );

  return (
    <ConfirmDialog
      open
      title={t('discord.panel.unlinkTitle')}
      body={t('discord.panel.unlinkBody')}
      actionLabel={t('discord.alerts.unlink')}
      failedLabel={(error) =>
        error instanceof Error && error.message === nothing
          ? nothing
          : t('discord.alerts.unlinkFailed')
      }
      onConfirm={remove}
      onClose={onClose}
    >
      {alerts &&
        option(
          ALERTS,
          t(alerts === 'link' ? 'discord.panel.removeLink' : 'discord.panel.removeChoices')
        )}
      {links.map((link) =>
        option(
          link.guildId,
          t('discord.panel.removeServer', { guildName: guildLabel(link.guildName, t) })
        )
      )}
      {alerts === 'choices' && links.length > 0 && (
        <p className="mt-2 text-xs text-text-dim">{t('discord.panel.removesAlerts')}</p>
      )}
    </ConfirmDialog>
  );
}
