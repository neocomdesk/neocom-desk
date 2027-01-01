import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFeedback } from './store';

const path = vi.hoisted(() => ({ current: '/' }));
vi.mock('@/app/routerPath', async (importActual) => ({
  ...(await importActual<typeof import('@/app/routerPath')>()),
  currentRouterPathname: () => path.current,
}));

const open = (pathname: string) => {
  path.current = pathname;
  useFeedback.getState().show();
  return useFeedback.getState().request?.page;
};

describe('feedback store', () => {
  beforeEach(() => useFeedback.setState(useFeedback.getInitialState(), true));

  it('reports the page it was opened on', () => {
    expect(open('/wallet/balance')).toBe('/wallet/balance');
  });

  it('reports no page for a share link, whose path carries its code', () => {
    useFeedback.getState().notePage('/wallet/balance');
    expect(open('/share/fleet/abc123')).toBeNull();
  });

  it('reports the last page before Help', () => {
    useFeedback.getState().notePage('/wallet/journal');
    useFeedback.getState().notePage('/help/support');
    expect(open('/help/support')).toBe('/wallet/journal');
  });

  it('reports no page when Help was the first one, or the path is unknown', () => {
    expect(open('/help/support')).toBeNull();
    expect(open('/nowhere/at/all')).toBeNull();
  });

  it('leaves a newer dialog open when an older send lands', () => {
    open('/wallet/balance');
    const first = useFeedback.getState().request!;
    open('/wallet/journal');
    useFeedback.getState().delivered(first);
    expect(useFeedback.getState()).toMatchObject({
      sent: true,
      request: { page: '/wallet/journal' },
    });
  });
});
