import { beforeEach, describe, expect, it, vi } from 'vitest';

const remote = vi.hoisted(() => ({ save: vi.fn(), revoke: vi.fn() }));
vi.mock('@/sync/corpSyncGrantApi', () => ({
  saveCorpKillmailGrantRemote: remote.save,
  revokeCorpKillmailGrantRemote: remote.revoke,
}));
const auth = vi.hoisted(() => ({ complete: vi.fn(), token: vi.fn() }));
vi.mock('@/auth/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/auth/session')>()),
  completeCorpKillmailsLogin: auth.complete,
  getValidAccessToken: auth.token,
}));
vi.mock('@/observability/reportFailure', () => ({ reportFailure: vi.fn() }));

import { completeCorpKillmailGrant, turnOffCorpKillmails } from './killmailGrant';

const login = (characterId: number) => ({
  expectedCharacterId: 111,
  characterId,
  corporationId: 98000001,
  name: `Pilot ${characterId}`,
  accessToken: 'access',
  refreshToken: 'refresh',
});

beforeEach(() => {
  vi.clearAllMocks();
  auth.token.mockResolvedValue('fresh');
});

describe('completeCorpKillmailGrant', () => {
  it('hands the tokens to the killmail grant, and nothing for another Character', async () => {
    auth.complete.mockResolvedValueOnce(login(111)).mockResolvedValueOnce(login(222));
    expect(await completeCorpKillmailGrant({ code: 'c', state: 's' })).toMatchObject({
      status: 'on',
    });
    expect(remote.save).toHaveBeenCalledWith(111, {
      corporationId: 98000001,
      accessToken: 'access',
      refreshToken: 'refresh',
    });
    expect(await completeCorpKillmailGrant({ code: 'c', state: 's' })).toMatchObject({
      status: 'mismatch',
      authorizedName: 'Pilot 222',
    });
    expect(remote.save).toHaveBeenCalledTimes(1);
  });
});

describe('turnOffCorpKillmails', () => {
  it("needs a role check for another Director's login, not for the holder's own", async () => {
    await turnOffCorpKillmails({ characterId: 1, corporationId: 5, asHolder: true });
    expect(remote.revoke).toHaveBeenLastCalledWith(1, { corporationId: 5 });
    await turnOffCorpKillmails({ characterId: 2, corporationId: 5, asHolder: false });
    expect(remote.revoke).toHaveBeenLastCalledWith(2, { corporationId: 5, accessToken: 'fresh' });
  });

  it('throws when the server could not do it', async () => {
    remote.revoke.mockRejectedValueOnce(new Error('down'));
    await expect(
      turnOffCorpKillmails({ characterId: 1, corporationId: 5, asHolder: true })
    ).rejects.toThrow('down');
  });
});
