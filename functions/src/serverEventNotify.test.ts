import { describe, expect, it, vi } from 'vitest';
import { notifyServerEvent, type ServerEventNotifyDeps } from './serverEventNotify.js';
import type { ClaimFiledFire } from './serverEvents.js';

const deps = (over: Partial<ServerEventNotifyDeps> = {}): ServerEventNotifyDeps => ({
  db: {} as ServerEventNotifyDeps['db'],
  now: () => 1000,
  push: { send: async () => 'sent' },
  log: vi.fn(),
  notifyBudgetMs: 5,
  ...over,
});

describe('notifyServerEvent', () => {
  it('logs and returns when the recipients cannot be read', async () => {
    const d = deps();
    await notifyServerEvent(
      'claimFiled',
      d,
      async () => {
        throw new Error('firestore down');
      },
      { corporationId: 1 }
    );
    expect(d.log).toHaveBeenCalledWith('claimFiled push failed', {
      corporationId: 1,
      error: 'Error',
    });
  });

  it('stops waiting once the budget runs out and logs it', async () => {
    const d = deps();
    await notifyServerEvent('claimFiled', d, () => new Promise<never>(() => {}), { opId: 'op-1' });
    expect(d.log).toHaveBeenCalledWith('claimFiled push timed out', { opId: 'op-1' });
  });

  it('does nothing without a push sender', async () => {
    const firesOf = vi.fn(async (): Promise<ClaimFiledFire[]> => []);
    await notifyServerEvent('claimFiled', deps({ push: undefined }), firesOf, {});
    expect(firesOf).not.toHaveBeenCalled();
  });
});
