import { useCallback, useState } from 'react';
import type { OrgKind } from '@/features/entities';
import { loadPilotProfile } from '@/features/travel/pilotLookup';
import { readLocal, writeLocal } from '@/lib/safeLocalStorage';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { LogoChoice } from './LogosToggle';

const bothKey = (typeId: number) => `shipLogos.${typeId}`;
const logoKey = (kind: OrgKind, typeId: number) => `shipLogos.${kind}.${typeId}`;
const savedLogo = (kind: OrgKind, typeId: number) =>
  (readLocal(logoKey(kind, typeId)) ?? readLocal(bothKey(typeId))) === '1';

export function useShipEmblems({
  typeId,
  shows,
  unavailable,
  listed,
}: {
  typeId: number;
  shows: Record<OrgKind, boolean>;
  unavailable: boolean;
  listed: boolean;
}) {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const isOn = (kind: OrgKind) => picked[logoKey(kind, typeId)] ?? savedLogo(kind, typeId);
  const load = useCallback(
    () => (characterId === null ? Promise.resolve(null) : loadPilotProfile(characterId)),
    [characterId]
  );
  const wanted =
    !unavailable &&
    characterId !== null &&
    ((listed && (shows.corporation || shows.alliance)) || isOn('corporation') || isOn('alliance'));
  const profile = useKeyedLoad(wanted ? String(characterId) : null, load).data;
  const choices: LogoChoice[] = [];
  if (profile) {
    const { corporationId, allianceId } = profile;
    choices.push({ kind: 'corporation', id: corporationId, on: isOn('corporation') });
    if (allianceId !== null)
      choices.push({ kind: 'alliance', id: allianceId, on: isOn('alliance') });
  }
  const offered = choices.filter(({ kind }) => shows[kind]);
  const onToggle = ({ kind, on }: LogoChoice) => {
    const key = logoKey(kind, typeId);
    setPicked({ ...picked, [key]: !on });
    writeLocal(key, on ? '0' : '1');
  };
  const drawn = (kind: OrgKind) =>
    choices.find((choice) => choice.kind === kind && choice.on)?.id ?? null;
  return {
    setting: offered.length > 0 ? { choices: offered, onToggle } : null,
    emblems: choices.some(({ on }) => on)
      ? { allianceId: drawn('alliance'), corporationId: drawn('corporation') }
      : null,
  };
}
