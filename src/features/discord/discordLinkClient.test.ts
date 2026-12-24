import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ claim: vi.fn(), call: vi.fn(), report: vi.fn() }));

vi.mock('@/db', () => ({
  db: { characters: { toCollection: () => ({ primaryKeys: async () => [1, 2, 3] }) } },
}));
vi.mock('@/auth/session', () => ({ getValidAccessToken: async () => 'at' }));
vi.mock('@/features/corpTaxBook/playerApi', () => ({ claimPlayerCharacters: mocks.claim }));
vi.mock('@/observability/reportFailure', () => ({ reportFailure: mocks.report }));
vi.mock('@/sync/signedInCallable', () => ({ callSignedIn: mocks.call }));
vi.mock('@/sync/routedCallable', () => ({ callRouted: vi.fn() }));

import { discordLinkBackend } from './discordLinkClient';

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.call.mockResolvedValue({ role: 'corpMember' });
});

it('sends the list of Characters before linking, so the role counts every one', async () => {
  await discordLinkBackend().link(2, 'tok');
  expect(mocks.claim).toHaveBeenCalledWith([2, 1, 3], 'tok');
  expect(mocks.call).toHaveBeenCalledWith(2, 'linkDiscordAccountCallable', {
    token: 'tok',
    accessToken: 'at',
  });
  expect(mocks.claim.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.call.mock.invocationCallOrder[0]
  );
});

it('still links when the list cannot be sent', async () => {
  mocks.claim.mockRejectedValue(new Error('down'));
  expect(await discordLinkBackend().link(2, 'tok')).toEqual({ role: 'corpMember' });
  expect(mocks.report).toHaveBeenCalled();
});
