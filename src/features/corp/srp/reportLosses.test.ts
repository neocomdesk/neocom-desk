// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { MAX_REPORTED_PER_CALL, REPORT_EVERY_MS, reportRecentLosses } from './reportLosses';

const mocks = vi.hoisted(() => ({
  character: vi.fn(),
  scopes: vi.fn(),
  status: vi.fn(),
  losses: vi.fn(),
  call: vi.fn(),
}));

vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));
vi.mock('@/auth/session', () => ({ getValidAccessToken: async () => 'tok' }));
vi.mock('@/db', () => ({ db: { characters: { get: mocks.character } } }));
vi.mock('@/app/grantedScopes', () => ({ loadGrantedScopes: mocks.scopes }));
vi.mock('../srpClient', () => ({ getSrpStatus: mocks.status }));
vi.mock('./lostLosses', () => ({ loadLostLosses: mocks.losses }));
vi.mock('@/sync/signedInCallable', () => ({ callSignedIn: mocks.call }));

const CHARACTER = 91000001;
const CORP = 98000001;
const NOW = Date.parse('2026-12-21T12:00:00Z');
const signal = { cancelled: false };
const loss = (killmailId: number, killedAt = NOW - 1000) => ({
  killmailId,
  killmailHash: `h${killmailId}`,
  killedAt,
});

describe('reportRecentLosses', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.values(mocks).forEach((mock) => mock.mockReset());
    signal.cancelled = false;
    mocks.character.mockResolvedValue({ corporationId: CORP });
    mocks.scopes.mockResolvedValue(
      new Set(requiredScopesForEndpoints(['getCharacterKillmailsRecent']))
    );
    mocks.status.mockResolvedValue({ enabled: true });
    mocks.losses.mockResolvedValue([loss(3), loss(2), loss(1)]);
    mocks.call.mockResolvedValue({ recorded: 3 });
  });

  it('reports each loss once and waits before asking again', async () => {
    await reportRecentLosses(CHARACTER, signal, NOW);
    expect(mocks.call).toHaveBeenCalledWith(CHARACTER, 'reportLossesCallable', {
      corporationId: CORP,
      accessToken: 'tok',
      losses: [
        { killmailId: 3, hash: 'h3' },
        { killmailId: 2, hash: 'h2' },
        { killmailId: 1, hash: 'h1' },
      ],
    });
    await reportRecentLosses(CHARACTER, signal, NOW + 1000);
    expect(mocks.call).toHaveBeenCalledTimes(1);
    mocks.losses.mockResolvedValue([loss(4), loss(3)]);
    await reportRecentLosses(CHARACTER, signal, NOW + REPORT_EVERY_MS);
    expect(mocks.call).toHaveBeenLastCalledWith(
      CHARACTER,
      'reportLossesCallable',
      expect.objectContaining({ losses: [{ killmailId: 4, hash: 'h4' }] })
    );
  });

  it('sends nothing when the corporation has SRP off or the scope is missing', async () => {
    mocks.status.mockResolvedValue({ enabled: false });
    await reportRecentLosses(CHARACTER, signal, NOW);
    expect(mocks.losses).not.toHaveBeenCalled();
    localStorage.clear();
    mocks.scopes.mockResolvedValue(new Set());
    await reportRecentLosses(CHARACTER, signal, NOW);
    expect(mocks.status).toHaveBeenCalledTimes(1);
    expect(mocks.call).not.toHaveBeenCalled();
  });

  it('caps one call and sends nothing when every loss was already reported', async () => {
    mocks.losses.mockResolvedValue(Array.from({ length: 30 }, (_, i) => loss(i + 1)));
    await reportRecentLosses(CHARACTER, signal, NOW);
    expect(mocks.call.mock.calls[0][2].losses).toHaveLength(MAX_REPORTED_PER_CALL);
    mocks.losses.mockResolvedValue([loss(1)]);
    await reportRecentLosses(CHARACTER, signal, NOW + REPORT_EVERY_MS);
    expect(mocks.call).toHaveBeenCalledTimes(1);
  });

  it('leaves out a loss older than the window the server keeps', async () => {
    mocks.losses.mockResolvedValue([loss(2), loss(1, NOW - 31 * 86_400_000)]);
    await reportRecentLosses(CHARACTER, signal, NOW);
    expect(mocks.call.mock.calls[0][2].losses).toEqual([{ killmailId: 2, hash: 'h2' }]);
  });

  it('does nothing for a character with no corporation or after being cancelled', async () => {
    mocks.character.mockResolvedValue(undefined);
    await reportRecentLosses(CHARACTER, signal, NOW);
    mocks.character.mockResolvedValue({ corporationId: CORP });
    signal.cancelled = true;
    await reportRecentLosses(CHARACTER, signal, NOW);
    expect(mocks.call).not.toHaveBeenCalled();
  });
});
