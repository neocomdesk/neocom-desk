import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGrantedScopes } from '@/app/grantedScopes';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { loadCharacterAssets } from '@/features/assets/assets';
import { readAssets } from './assetsForReadiness';

vi.mock('@/app/grantedScopes', () => ({ loadGrantedScopes: vi.fn() }));
vi.mock('@/features/assets/assets', () => ({ loadCharacterAssets: vi.fn() }));

const cached = (over: object = {}) => ({
  needsReauth: false,
  cached: { data: [], truncated: false, fromCache: false, fetchedAt: new Date(5), ...over },
});

describe('readAssets', () => {
  beforeEach(() => {
    vi.mocked(loadGrantedScopes).mockResolvedValue(
      new Set(requiredScopesForEndpoints(['getCharacterAssets']))
    );
  });

  it.each([
    ['missing', { needsReauth: false, cached: null }],
    ['scope', { needsReauth: true, cached: null }],
    ['truncated', cached({ truncated: true })],
    ['stale', cached({ fromCache: true, expiresAt: new Date(0) })],
  ])('reports %s assets as unreliable', async (problem, result) => {
    vi.mocked(loadCharacterAssets).mockResolvedValue(result as never);
    expect(await readAssets(1)).toEqual({ ok: false, problem });
  });

  it('reports a missing permission', async () => {
    vi.mocked(loadGrantedScopes).mockResolvedValue(new Set());
    expect(await readAssets(1)).toEqual({ ok: false, problem: 'scope' });
  });

  it('returns fresh assets with their time', async () => {
    vi.mocked(loadCharacterAssets).mockResolvedValue(cached() as never);
    expect(await readAssets(1)).toEqual({ ok: true, assets: [], at: 5 });
  });
});
