import { beforeEach, describe, expect, it, vi } from 'vitest';

const loaded = vi.hoisted(() => ({ pages: new Set<string>(), warm: vi.fn(async () => {}) }));
vi.mock('./Layout', () => ({
  get Layout() {
    loaded.pages.add('Layout');
    return () => null;
  },
}));
vi.mock('@/routes/Overview', () => ({
  get Overview() {
    loaded.pages.add('Overview');
    return () => null;
  },
}));
vi.mock('@/routes/Ships', () => ({
  get Ships() {
    loaded.pages.add('Ships');
    return () => null;
  },
}));
vi.mock('@/features/fittings/warmFittingEditor', () => ({ warmFittingEditor: loaded.warm }));

let paint: () => void;

async function boot(pathname: string) {
  const { preloadSignedInShell } = await import('./routeChunks');
  preloadSignedInShell(pathname);
}

beforeEach(() => {
  vi.resetModules();
  loaded.pages.clear();
  loaded.warm.mockClear();
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
  paint = () => frames.splice(0).forEach((run) => run(0));
  return () => vi.unstubAllGlobals();
});

describe('preloadSignedInShell', () => {
  it.each(['/', '/overview', '/alerts', '/callback'])(
    'loads Overview beside the frame on %s',
    async (pathname) => {
      await boot(pathname);
      await vi.waitFor(() => expect([...loaded.pages].sort()).toEqual(['Layout', 'Overview']));
      expect(loaded.warm).not.toHaveBeenCalled();
    }
  );

  it.each(['/ships/fittings/edit', '/ships/fittings/edit/'])(
    'waits for the frame to paint, then loads the editor and its data on %s',
    async (pathname) => {
      const { loadLayout } = await import('./routeChunks');
      await boot(pathname);
      await loadLayout();
      await Promise.resolve();
      expect([...loaded.pages]).toEqual(['Layout']);
      expect(loaded.warm).not.toHaveBeenCalled();

      paint();
      await vi.waitFor(() => expect(loaded.warm).toHaveBeenCalledOnce());
      await vi.waitFor(() => expect([...loaded.pages]).toEqual(['Layout', 'Ships']));
    }
  );

  it('does not start the editor data on another ship page', async () => {
    const { loadLayout } = await import('./routeChunks');
    await boot('/ships');
    await loadLayout();
    await Promise.resolve();
    paint();
    await vi.waitFor(() => expect([...loaded.pages]).toEqual(['Layout', 'Ships']));
    expect(loaded.warm).not.toHaveBeenCalled();
  });
});
