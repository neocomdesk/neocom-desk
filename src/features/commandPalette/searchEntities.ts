import { postUniverseIds } from '@/esi/endpoints';
import { searchTypedMailRecipients } from '@/features/character/mailRecipientSearch';
import type { EntityHit } from './entitiesProvider';

export async function searchEntities(
  query: string,
  signal: AbortSignal,
  searchAs: number | null
): Promise<EntityHit[]> {
  const [exact, partial] = await Promise.all([
    postUniverseIds([query], { signal }),
    searchAs === null ? [] : searchTypedMailRecipients(searchAs, query, signal).catch(() => []),
  ]);
  const hits: EntityHit[] = [
    ...(exact.characters ?? []).map((hit) => ({ kind: 'character' as const, ...hit })),
    ...(exact.corporations ?? []).map((hit) => ({ kind: 'corporation' as const, ...hit })),
    ...(exact.alliances ?? []).map((hit) => ({ kind: 'alliance' as const, ...hit })),
    ...partial.map(({ type, id, name }) => ({ kind: type, id, name })),
  ];
  return [...new Map(hits.map((hit) => [`${hit.kind}:${hit.id}`, hit])).values()];
}
