import { useCallback } from 'react';
import { useCharacterIdsWithScopes } from '@/app/useGrantedScopes';
import { lossChoices } from '@/engine/fleets/lossChoices';
import type { FleetOp } from '@/engine/fleets/types';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { loadLostLosses } from '@/features/corp/srp/lostLosses';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

const KILLMAIL_SCOPES = requiredScopesForEndpoints(['getCharacterKillmailsRecent']);

export function useLossChoices(op: FleetOp, characterId: number) {
  const granted = useCharacterIdsWithScopes(KILLMAIL_SCOPES, [characterId])?.has(characterId);
  const load = useKeyedLoad(
    granted ? String(characterId) : null,
    useCallback(() => loadLostLosses(characterId), [characterId])
  );
  const now = useTicker(MINUTE_MS);
  const claimed = (op.claims ?? []).map((claim) => claim.killmailId);
  const choices =
    load.status === 'ready'
      ? lossChoices(load.data, { startedAt: op.startedAt, endedAt: op.endedAt, now }, claimed)
      : [];
  return choices;
}
