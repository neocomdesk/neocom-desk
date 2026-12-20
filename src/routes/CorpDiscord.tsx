import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { CorpDenied } from '@/features/corp/CorpDenied';
import { CorpRolesGate } from '@/features/corp/CorpRolesGate';
import { useCorpRouteGate } from '@/features/corp/useCorpRouteGate';
import { DiscordPage } from '@/features/corp/discord/DiscordPage';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useActiveCharacter } from '@/stores/activeCharacter';

export function CorpDiscord() {
  const { t } = useTranslation();
  const gate = useCorpRouteGate((capabilities) => capabilities.canConfigureDiscord);
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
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
    ) : gate.status === 'ready' && characterId !== null && corporationId !== null ? (
      <DiscordPage
        key={`${characterId}:${corporationId}`}
        characterId={characterId}
        corporationId={corporationId}
      />
    ) : null;
  return <CorpRolesGate gate={gate}>{content}</CorpRolesGate>;
}
