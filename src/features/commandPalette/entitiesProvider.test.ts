import { describe, expect, it, vi } from 'vitest';
import { createEntitiesProvider, type EntityHit } from './entitiesProvider';

const MERO: EntityHit = { kind: 'character', id: 42, name: 'Mero Otichoda' };

function setup(
  search = vi.fn().mockResolvedValue([MERO]),
  debounceMs = 0,
  shownElsewhere: (hit: EntityHit) => boolean = () => false
) {
  const openPilot = vi.fn();
  const openInfo = vi.fn();
  const provider = createEntitiesProvider({
    search,
    shownElsewhere,
    openPilot,
    openInfo,
    describe: (kind) => kind,
    pilotLabel: 'Pilot Lookup',
    infoLabel: 'Show info',
    debounceMs,
  });
  return { provider, search, openPilot, openInfo };
}

describe('entities provider', () => {
  it('opens a pilot in Pilot Lookup, with Show info as the second action', async () => {
    const { provider, openPilot, openInfo } = setup();
    const [pilot] = await provider.search('mero oti', new AbortController().signal);
    pilot!.run();
    expect(openPilot).toHaveBeenCalledWith(42);
    void pilot!.actions![0]!.run();
    expect(openInfo).toHaveBeenCalledWith('character', 42);
  });

  it('opens a corporation or alliance in Show info', async () => {
    const { provider, openInfo } = setup(
      vi.fn().mockResolvedValue([{ kind: 'alliance', id: 7, name: 'Goonswarm Federation' }])
    );
    const [alliance] = await provider.search('Goonswarm Federation', new AbortController().signal);
    alliance!.run();
    expect(openInfo).toHaveBeenCalledWith('alliance', 7);
  });

  it('leaves out what another group already shows', async () => {
    const { provider } = setup(undefined, 0, () => true);
    expect(await provider.search('mero', new AbortController().signal)).toEqual([]);
  });

  it('answers a query that is not shaped like a name at once, without a pending lookup or a request', () => {
    const { provider, search } = setup();
    expect(provider.search('a;b?', new AbortController().signal)).toEqual([]);
    expect(search).not.toHaveBeenCalled();
  });

  it('waits for three characters before the palette runs it', () => {
    expect(setup().provider.minQueryLength).toBe(3);
  });

  it('shows at most six results', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      kind: 'character',
      id: i + 1,
      name: `Mero ${i}`,
    }));
    const { provider } = setup(vi.fn().mockResolvedValue(many));
    expect(await provider.search('mero', new AbortController().signal)).toHaveLength(6);
  });

  it('returns nothing when nothing matches', async () => {
    const { provider } = setup(vi.fn().mockResolvedValue([]));
    expect(await provider.search('Nobody Here', new AbortController().signal)).toEqual([]);
  });

  it.each(['two\nlines', 'x'.repeat(51), 'a;b?', '<script>'])(
    'does not look up %j, which cannot be a name',
    async (query) => {
      const { provider, search } = setup();
      expect(await provider.search(query, new AbortController().signal)).toEqual([]);
      expect(search).not.toHaveBeenCalled();
    }
  );

  it('makes no request when the query is replaced before the pause ends', async () => {
    const { provider, search } = setup(undefined, 50);
    const controller = new AbortController();
    const pending = provider.search('Mero Otichoda', controller.signal);
    controller.abort();
    expect(await pending).toEqual([]);
    expect(search).not.toHaveBeenCalled();
  });

  it('lets a failed lookup reject, so the palette shows its group error rather than no results', async () => {
    const { provider } = setup(vi.fn().mockRejectedValue(new Error('offline')));
    await expect(provider.search('Mero Otichoda', new AbortController().signal)).rejects.toThrow(
      'offline'
    );
  });
});
