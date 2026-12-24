import { completeCorpKillmailsLogin, getValidAccessToken } from '@/auth/session';
import { reportFailure } from '@/observability/reportFailure';
import { handOverCorpGrant, type CorpSyncGrantOutcome } from '../taxBook/syncGrant';

export interface CorpKillmailCallbackState {
  corpKillmailGrant: CorpSyncGrantOutcome | { status: 'cancelled' };
}

export async function completeCorpKillmailGrant(params: {
  code: string;
  state: string;
}): Promise<CorpSyncGrantOutcome> {
  return handOverCorpGrant(await completeCorpKillmailsLogin(params), async (characterId, grant) => {
    const { saveCorpKillmailGrantRemote } = await import('@/sync/corpSyncGrantApi');
    await saveCorpKillmailGrantRemote(characterId, grant);
  });
}

export async function turnOffCorpKillmails(args: {
  characterId: number;
  corporationId: number;
  asHolder: boolean;
}): Promise<void> {
  const { characterId, corporationId, asHolder } = args;
  try {
    const { revokeCorpKillmailGrantRemote } = await import('@/sync/corpSyncGrantApi');
    await revokeCorpKillmailGrantRemote(characterId, {
      corporationId,
      ...(asHolder ? {} : { accessToken: await getValidAccessToken(characterId) }),
    });
  } catch (error) {
    reportFailure('auth', error);
    throw error;
  }
}
