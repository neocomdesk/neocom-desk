import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterAffiliation } from '@/esi/endpoints';

const resolveAffiliations = vi.hoisted(() => vi.fn());
const resolveNames = vi.hoisted(() => vi.fn());
vi.mock('@/features/character/affiliations', () => ({ resolveAffiliations }));
vi.mock('@/features/character/names', () => ({ resolveNames }));

import { loadLeftCorp } from './leftCorp';

const CORP = 98000001;
const now = (entries: [number, number][]) =>
  new Map<number, CharacterAffiliation>(
    entries.map(([id, corporation_id]) => [id, { character_id: id, corporation_id }])
  );

describe('loadLeftCorp', () => {
  beforeEach(() => {
    resolveAffiliations.mockReset();
    resolveNames.mockReset().mockResolvedValue(new Map([[98000002, 'Tallow Reach Freight']]));
  });

  it('names the new corp of each member who is no longer in this one', async () => {
    resolveAffiliations.mockResolvedValue(
      now([
        [1, CORP],
        [2, 98000002],
      ])
    );
    expect(await loadLeftCorp([1, 2], CORP)).toEqual(
      new Map([[2, { corporationName: 'Tallow Reach Freight' }]])
    );
    expect(resolveNames).toHaveBeenCalledWith([98000002]);
  });

  it('says nothing about a member the lookup did not answer for', async () => {
    resolveAffiliations.mockResolvedValue(now([]));
    expect((await loadLeftCorp([1, 2], CORP)).size).toBe(0);
    expect(resolveNames).not.toHaveBeenCalled();
  });

  it('still says a member left when the new corp has no name', async () => {
    resolveAffiliations.mockResolvedValue(now([[2, 98000003]]));
    expect(await loadLeftCorp([2], CORP)).toEqual(new Map([[2, { corporationName: null }]]));
    resolveNames.mockRejectedValue(new Error('offline'));
    expect(await loadLeftCorp([2], CORP)).toEqual(new Map([[2, { corporationName: null }]]));
  });
});
