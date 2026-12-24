import { getValidAccessToken } from '@/auth/session';
import { underFirebaseSession } from '@/features/communities/pledgeWrites';
import { HOUR_MS } from '@/lib/age';
import { readLocal, writeLocal } from '@/lib/safeLocalStorage';
import { callRouted } from '@/sync/routedCallable';
import { callSignedIn } from '@/sync/signedInCallable';
import { ensureSignedIn } from '@/sync/syncAuth';

export const CLAIM_TOKEN_CAP = 10;

export interface ClaimResult {
  playerId: string;
  characterIds: number[];
  dropped: number[];
}

export const UNUSED_LIST_RECHECK_MS = HOUR_MS;
const UNUSED_LIST_KEY = 'neocom.playerListUnused';

export async function claimPlayerCharactersWhenUsed(
  characterIds: readonly number[],
  now: number = Date.now()
): Promise<ClaimResult | null> {
  const characters = [...characterIds].sort((a, b) => a - b).join(',');
  const [checked, at] = readLocal(UNUSED_LIST_KEY)?.split('@') ?? [];
  if (checked === characters && now - Number(at) < UNUSED_LIST_RECHECK_MS) return null;
  let answered = false;
  let user: number | undefined;
  for (const characterId of characterIds) {
    try {
      const { used } = await callSignedIn<Record<string, never>, { used: boolean }>(
        characterId,
        'playerListUsedCallable',
        {}
      );
      answered = true;
      if (used) {
        user = characterId;
        break;
      }
    } catch {}
  }
  if (user !== undefined)
    return claimPlayerCharacters([user, ...characterIds.filter((id) => id !== user)]);
  if (answered) writeLocal(UNUSED_LIST_KEY, `${characters}@${now}`);
  return null;
}

export async function claimPlayerCharacters(
  characterIds: readonly number[],
  discordLinkToken?: string
): Promise<ClaimResult | null> {
  const live: { characterId: number; accessToken: string }[] = [];
  for (const characterId of characterIds) {
    try {
      live.push({ characterId, accessToken: await getValidAccessToken(characterId) });
    } catch {}
    if (live.length === CLAIM_TOKEN_CAP) break;
  }
  if (live.length < 1) return null;
  const caller = live[0].characterId;
  return underFirebaseSession(async () => {
    await ensureSignedIn(caller);
    return callRouted<{ accessTokens: string[]; discordLinkToken?: string }, ClaimResult>(
      'claimPlayerCharactersCallable',
      {
        accessTokens: live.map((l) => l.accessToken),
        ...(discordLinkToken === undefined ? {} : { discordLinkToken }),
      },
      caller
    );
  });
}

export function declineLink(
  characterId: number,
  link: { corporationId: number; minerId: string }
): Promise<void> {
  return underFirebaseSession(async () => {
    await ensureSignedIn(characterId);
    await callRouted<typeof link, { declined: true }>(
      'declineCorpTaxBookLinkCallable',
      link,
      characterId
    );
  });
}

export async function unlinkPlayerCharacter(characterId: number): Promise<void> {
  await callSignedIn<Record<string, never>, { unlinked: boolean }>(
    characterId,
    'unlinkPlayerCharacterCallable',
    {}
  );
}
