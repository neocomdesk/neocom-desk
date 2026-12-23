import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { db } from '@/db';
import type { VettingReviewSummary, VettingState } from '@/engine/vetting';
import { GLOBAL_CACHE_CHARACTER_ID, STALE_AFTER } from '@/esi/cache';
import { ESI_BASE_URL } from '@/esi/client';
import { mswServer } from '@/test/msw';
import { useLeftCorp } from './leftCorp';

const server = mswServer();
const CORP = 98000001;
const NEW_CORP = 98000002;
const PILOT = 2118000060;
const GONE = 2118000004;
const gone = { characterId: GONE, name: 'Joss Arden', corporationName: 'Old Corp' };

const review = (
  id: string,
  over: Partial<Pick<VettingReviewSummary, 'kind' | 'state' | 'pilot'>> = {}
) => ({
  id,
  kind: 'promotion' as const,
  state: 'requested' as VettingState,
  pilot: { characterId: PILOT, name: 'Dorn Kessel', corporationName: 'Old Corp' },
  ...over,
});
const cached = (corporation_id: number, age: number, id = PILOT) =>
  db.esiCache.put({
    characterId: GLOBAL_CACHE_CHARACTER_ID,
    key: `affiliation:${id}`,
    value: { character_id: id, corporation_id },
    fetchedAt: Date.now() - age,
  });
const esiSays = (corporation_id: number | null) =>
  server.use(
    http.post(`${ESI_BASE_URL}/characters/affiliation`, async ({ request }) => {
      if (corporation_id === null) return HttpResponse.error();
      const ids = (await request.json()) as number[];
      return HttpResponse.json(ids.map((character_id) => ({ character_id, corporation_id })));
    })
  );
const namesSay = (ok: boolean) =>
  server.use(
    http.post(`${ESI_BASE_URL}/universe/names`, () =>
      ok
        ? HttpResponse.json([
            { id: NEW_CORP, name: 'Tallow Reach Freight', category: 'corporation' },
          ])
        : HttpResponse.error()
    )
  );

beforeEach(async () => {
  await db.esiCache.clear();
  namesSay(true);
});

describe('useLeftCorp', () => {
  it('names the new corp of a member who left', async () => {
    esiSays(NEW_CORP);
    const { result } = renderHook(() => useLeftCorp([review('r1')], CORP));
    await waitFor(() =>
      expect(result.current.get('r1')).toEqual({ corporationName: 'Tallow Reach Freight' })
    );
  });

  it('never labels a current member from a lapsed answer', async () => {
    await cached(NEW_CORP, STALE_AFTER.default + 1);
    await cached(NEW_CORP, 0, GONE);
    esiSays(CORP);
    const seen = new Set<string>();
    renderHook(() => {
      for (const id of useLeftCorp([review('r1'), review('r2', { pilot: gone })], CORP).keys()) {
        seen.add(id);
      }
    });
    await waitFor(() => expect(seen.has('r2')).toBe(true));
    expect([...seen]).toEqual(['r2']);
  });

  it('labels a leaver whose lapsed answer still had them in the corp', async () => {
    await cached(CORP, STALE_AFTER.default + 1);
    esiSays(NEW_CORP);
    const { result } = renderHook(() => useLeftCorp([review('r1')], CORP));
    await waitFor(() => expect(result.current.has('r1')).toBe(true));
  });

  it('shows no label when the lapsed answer cannot be refreshed', async () => {
    await cached(NEW_CORP, STALE_AFTER.default + 1);
    await cached(NEW_CORP, 0, GONE);
    esiSays(null);
    const { result } = renderHook(() =>
      useLeftCorp([review('r1'), review('r2', { pilot: gone })], CORP)
    );
    await waitFor(() => expect([...result.current.keys()]).toEqual(['r2']));
  });

  it('still says a member left when the new corp has no name', async () => {
    esiSays(NEW_CORP);
    namesSay(false);
    const { result } = renderHook(() => useLeftCorp([review('r1')], CORP));
    await waitFor(() => expect(result.current.get('r1')).toEqual({ corporationName: null }));
  });

  it('labels only the live promotion among the reviews of one pilot', async () => {
    esiSays(NEW_CORP);
    const rows = [
      review('live'),
      review('old', { state: 'withdrawn' }),
      review('applied', { kind: 'application', state: 'open' }),
    ];
    const { result } = renderHook(() => useLeftCorp(rows, CORP));
    await waitFor(() => expect([...result.current.keys()]).toEqual(['live']));
  });
});
