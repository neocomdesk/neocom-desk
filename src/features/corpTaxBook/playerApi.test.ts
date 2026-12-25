// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const callRouted = vi.fn();
const ensureSignedIn = vi.fn<(id: number) => Promise<string>>(async () => 'uid');
const getValidAccessToken = vi.fn();

vi.mock('@/sync/routedCallable', () => ({
  callRouted: (name: string, data: unknown, id: number) => callRouted(name, data, id),
}));
vi.mock('@/sync/syncAuth', () => ({ ensureSignedIn: (id: number) => ensureSignedIn(id) }));
vi.mock('@/features/communities/pledgeWrites', () => ({
  underFirebaseSession: <T>(fn: () => Promise<T>) => fn(),
}));
vi.mock('@/auth/session', () => ({
  getValidAccessToken: (id: number) => getValidAccessToken(id),
}));

import {
  claimPlayerCharacters,
  claimPlayerCharactersWhenUsed,
  declineLink,
  UNUSED_LIST_RECHECK_MS,
} from './playerApi';

beforeEach(() => {
  localStorage.clear();
  callRouted.mockReset();
  ensureSignedIn.mockClear();
  getValidAccessToken.mockReset();
});

describe('claimPlayerCharacters', () => {
  it('sends only short-lived access tokens, one per character, signed in as the first live one', async () => {
    getValidAccessToken.mockImplementation(async (id: number) => `at-${id}`);
    callRouted.mockResolvedValue({ playerId: '1', characterIds: [1, 2], dropped: [] });
    const out = await claimPlayerCharacters([1, 2]);
    expect(out?.characterIds).toEqual([1, 2]);
    expect(ensureSignedIn).toHaveBeenCalledWith(1);
    expect(callRouted).toHaveBeenCalledWith(
      'claimPlayerCharactersCallable',
      { accessTokens: ['at-1', 'at-2'] },
      1
    );
  });

  it('skips a character whose login expired and still claims the rest', async () => {
    getValidAccessToken.mockImplementation(async (id: number) => {
      if (id === 1) throw new Error('invalid_grant');
      return `at-${id}`;
    });
    callRouted.mockResolvedValue({ playerId: '2', characterIds: [2, 3], dropped: [] });
    await claimPlayerCharacters([1, 2, 3]);
    expect(callRouted).toHaveBeenCalledWith(
      'claimPlayerCharactersCallable',
      { accessTokens: ['at-2', 'at-3'] },
      2
    );
  });

  it('claims with one live character, so a sold character is dropped from its old owner', async () => {
    getValidAccessToken.mockImplementation(async (id: number) => {
      if (id === 1) throw new Error('x');
      return 'at';
    });
    callRouted.mockResolvedValue({ playerId: '2', characterIds: [2], dropped: [] });
    await claimPlayerCharacters([1, 2]);
    expect(callRouted).toHaveBeenCalledWith(
      'claimPlayerCharactersCallable',
      { accessTokens: ['at'] },
      2
    );
  });

  it('claims nothing when no character is live', async () => {
    getValidAccessToken.mockRejectedValue(new Error('x'));
    expect(await claimPlayerCharacters([1, 2])).toBeNull();
    expect(callRouted).not.toHaveBeenCalled();
  });

  it('caps at 10 tokens per call', async () => {
    getValidAccessToken.mockImplementation(async (id: number) => `at-${id}`);
    callRouted.mockResolvedValue({ playerId: '1', characterIds: [], dropped: [] });
    await claimPlayerCharacters(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(callRouted.mock.calls[0][1].accessTokens).toHaveLength(10);
  });
});

describe('claimPlayerCharactersWhenUsed', () => {
  const NOW = 1_800_000_000_000;
  const answer = (usedBy: number[]) => {
    getValidAccessToken.mockImplementation(async (id: number) => `at-${id}`);
    callRouted.mockImplementation(async (name: string, _data: unknown, id: number) =>
      name === 'playerListUsedCallable'
        ? { used: usedBy.includes(id) }
        : { playerId: '1', characterIds: [], dropped: [] }
    );
  };

  it('sends no list when nothing uses it, each Character asking only for itself', async () => {
    answer([]);
    expect(await claimPlayerCharactersWhenUsed([1, 2], NOW)).toBeNull();
    expect(callRouted.mock.calls).toEqual([
      ['playerListUsedCallable', {}, 1],
      ['playerListUsedCallable', {}, 2],
    ]);
  });

  it('sends every Character once one of them needs the list', async () => {
    answer([2]);
    await claimPlayerCharactersWhenUsed([1, 2, 3], NOW);
    expect(callRouted).toHaveBeenLastCalledWith(
      'claimPlayerCharactersCallable',
      { accessTokens: ['at-2', 'at-1', 'at-3'] },
      2
    );
  });

  it('asks again after the wait, or at once for a new set of Characters', async () => {
    answer([]);
    await claimPlayerCharactersWhenUsed([1], NOW);
    await claimPlayerCharactersWhenUsed([1], NOW + UNUSED_LIST_RECHECK_MS - 1);
    expect(callRouted).toHaveBeenCalledTimes(1);
    await claimPlayerCharactersWhenUsed([1], NOW + UNUSED_LIST_RECHECK_MS);
    expect(callRouted).toHaveBeenCalledTimes(2);
    await claimPlayerCharactersWhenUsed([1, 2], NOW + UNUSED_LIST_RECHECK_MS);
    expect(callRouted).toHaveBeenCalledTimes(4);
  });

  it('waits after a check even when one Character has an expired login', async () => {
    answer([]);
    ensureSignedIn.mockImplementationOnce(() => Promise.reject(new Error('expired')));
    await claimPlayerCharactersWhenUsed([1, 2], NOW);
    await claimPlayerCharactersWhenUsed([1, 2], NOW + 1);
    expect(callRouted).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when every check fails, and asks again next time', async () => {
    callRouted.mockRejectedValue(new Error('offline'));
    expect(await claimPlayerCharactersWhenUsed([1], NOW)).toBeNull();
    await claimPlayerCharactersWhenUsed([1], NOW + 1);
    expect(callRouted.mock.calls.map(([name]) => name)).toEqual([
      'playerListUsedCallable',
      'playerListUsedCallable',
    ]);
  });
});

describe('declineLink', () => {
  it('runs as the added character', async () => {
    callRouted.mockResolvedValue({ declined: true });
    await declineLink(7, { corporationId: 9, minerId: 'solo:3' });
    expect(ensureSignedIn).toHaveBeenCalledWith(7);
    expect(callRouted).toHaveBeenCalledWith(
      'declineCorpTaxBookLinkCallable',
      { corporationId: 9, minerId: 'solo:3' },
      7
    );
  });
});
