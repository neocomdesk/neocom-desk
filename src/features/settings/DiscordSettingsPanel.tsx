import { useCorpRouteGate } from '@/features/corp/useCorpRouteGate';
import { DiscordSettings } from '@/features/corp/discord/DiscordSettings';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useActiveCharacter } from '@/stores/activeCharacter';

export function DiscordSettingsPanel() {
  const gate = useCorpRouteGate((capabilities) => capabilities.canConfigureDiscord);
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
  if (gate.status !== 'ready' || characterId === null || corporationId === null) return null;
  return (
    <DiscordSettings
      key={`${characterId}:${corporationId}`}
      characterId={characterId}
      corporationId={corporationId}
    />
  );
}
