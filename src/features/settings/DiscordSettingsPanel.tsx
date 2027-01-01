import { CorpRolesGate } from '@/features/corp/CorpRolesGate';
import { useCorpRouteGate } from '@/features/corp/useCorpRouteGate';
import { DiscordSettings } from '@/features/corp/discord/DiscordSettings';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useActiveCharacter } from '@/stores/activeCharacter';

export function DiscordSettingsPanel() {
  const gate = useCorpRouteGate((capabilities) => capabilities.canConfigureDiscord);
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
  if (gate.status === 'denied') return null;
  return (
    <CorpRolesGate gate={gate}>
      {characterId !== null && corporationId !== null && (
        <DiscordSettings
          key={`${characterId}:${corporationId}`}
          characterId={characterId}
          corporationId={corporationId}
        />
      )}
    </CorpRolesGate>
  );
}
