import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { CorpDenied } from '@/features/corp/CorpDenied';
import { CorpRolesGate } from '@/features/corp/CorpRolesGate';
import { useCorpRouteGate } from '@/features/corp/useCorpRouteGate';
import { DiscordPage } from '@/features/corp/discord/DiscordPage';

export function CorpDiscord() {
  const { t } = useTranslation();
  const gate = useCorpRouteGate((capabilities) => capabilities.canConfigureDiscord);
  const content =
    gate.status === 'denied' ? (
      <div className="mx-auto max-w-page space-y-4">
        <PageHeader title={t('corp.discord.title')} />
        <CorpDenied
          reason={gate.reason}
          title={t('corp.discord.deniedTitle')}
          hint={t('corp.discord.deniedHint')}
          roleLine={t('corp.discord.roleLine')}
        />
      </div>
    ) : gate.status === 'ready' ? (
      <DiscordPage />
    ) : null;
  return <CorpRolesGate gate={gate}>{content}</CorpRolesGate>;
}
