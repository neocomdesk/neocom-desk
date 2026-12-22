import { describe, expect, it } from 'vitest';
import { dmOffOf, isDmKind } from './discordDmQueue.js';
import { dmContent, pickRecipient } from './discordDms.js';

const URL = 'https://neocomdesk.com';

describe('dmContent', () => {
  it('names the corporation and links the Late notice', () => {
    const text = dmContent(
      {
        kind: 'lateNotice',
        final: false,
        corporationName: 'Mining *Co*',
        path: '/corp-tax-book/verify/abc',
      },
      URL
    );
    expect(text).toBe(
      'Mining Co sent you a Late notice for mining tax. Read it: https://neocomdesk.com/corp-tax-book/verify/abc'
    );
  });

  it('says a final statement when the account was closed', () => {
    const text = dmContent(
      { kind: 'lateNotice', final: true, corporationName: null, path: '/corp-tax-book/verify/x' },
      URL
    );
    expect(text).toContain('Your corporation sent you a final statement');
  });

  it('words each SRP state', () => {
    const base = { kind: 'srp' as const, killmailId: 123, amount: 150_000_000 };
    expect(dmContent({ ...base, state: 'approved' }, URL)).toBe(
      'Your SRP claim for killmail 123 was approved for 150.0M ISK. https://neocomdesk.com/corp/srp'
    );
    expect(dmContent({ ...base, state: 'paid' }, URL)).toContain('was paid: 150.0M ISK');
    expect(dmContent({ ...base, state: 'rejected' }, URL)).toContain('was rejected');
  });
});

describe('pickRecipient', () => {
  const on = { lateNotice: false, srp: false };
  it('has nobody without a link', () => {
    expect(pickRecipient([], 'srp')).toBeNull();
  });

  it('skips accounts that turned that kind off', () => {
    expect(
      pickRecipient(
        [
          { discordUserId: 'a', dmOff: { ...on, srp: true } },
          { discordUserId: 'b', dmOff: on },
        ],
        'srp'
      )
    ).toBe('b');
    expect(
      pickRecipient([{ discordUserId: 'a', dmOff: { ...on, lateNotice: true } }], 'lateNotice')
    ).toBe('dm-off');
  });
});

describe('dmOffOf and isDmKind', () => {
  it('reads only true flags', () => {
    expect(dmOffOf({ lateNotice: true, srp: 'yes' })).toEqual({ lateNotice: true, srp: false });
    expect(dmOffOf(undefined)).toEqual({ lateNotice: false, srp: false });
  });

  it('knows the kinds', () => {
    expect(isDmKind('srp')).toBe(true);
    expect(isDmKind('fleet')).toBe(false);
  });
});
