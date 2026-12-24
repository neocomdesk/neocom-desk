import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadWarfareDoc, resetWarfareCache, WARFARE_R2_URL } from './warfareData';

const DOC = { updatedAt: 5, changes: null, days: [], insurgencies: { updatedAt: 5, active: [] } };

describe('loadWarfareDoc', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetWarfareCache();
  });

  it('reads the snapshot from R2', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json(DOC));
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadWarfareDoc()).toEqual(DOC);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(WARFARE_R2_URL);
  });

  it('keeps the last good snapshot, with its own time, when a refresh fails', async () => {
    vi.stubGlobal('fetch', async () => Response.json(DOC));
    await loadWarfareDoc();
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await loadWarfareDoc()).updatedAt).toBe(5);
  });

  it.each([
    ['a 404', async () => new Response('', { status: 404 })],
    ['an odd body', async () => Response.json([1])],
    ['no connection', () => Promise.reject(new Error('offline'))],
  ])('fails, never reads as empty, on %s', async (_name, respond) => {
    vi.stubGlobal('fetch', respond);
    await expect(loadWarfareDoc()).rejects.toThrow(/unavailable/);
  });
});
