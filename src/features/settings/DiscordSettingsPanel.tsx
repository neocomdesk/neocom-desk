import { useTranslation } from 'react-i18next';
import { CorpDenied } from '@/features/corp/CorpDenied';
import { CorpRolesGate } from '@/features/corp/CorpRolesGate';
import { useCorpRouteGate } from '@/features/corp/useCorpRouteGate';
import { DiscordSettings } from '@/features/corp/discord/DiscordSettings';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useActiveCharacter } from '@/stores/activeCharacter';

export function DiscordSettingsPanel() {
  const { t } = useTranslation();
  const gate = useCorpRouteGate((capabilities) => capabilities.canConfigureDiscord);
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
  const content =
    gate.status === 'denied' ? (
      <CorpDenied
        reason={gate.reason}
        title={t('corp.discord.deniedTitle')}
        hint={t('corp.discord.deniedHint')}
        roleLine={t('corp.discord.roleLine')}
      />
    ) : gate.status === 'ready' && characterId !== null && corporationId !== null ? (
      <DiscordSettings
        key={`${characterId}:${corporationId}`}
        characterId={characterId}
        corporationId={corporationId}
      />
    ) : null;
  return <CorpRolesGate gate={gate}>{content}</CorpRolesGate>;
}
