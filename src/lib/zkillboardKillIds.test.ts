import { describe, expect, it } from 'vitest';
import { parseKillHistory } from './zkillboard';

const entry = (extra: object) => ({
  killmail_time: '2026-12-25T19:00:00Z',
  attackers: [{ character_id: 7, ship_type_id: 22456 }],
  ...extra,
});

describe('parseKillHistory killmail ids', () => {
  it('keeps the killmail id and hash for opening the killmail', () => {
    expect(
      parseKillHistory([entry({ killmail_id: 42, zkb: { hash: 'abc' } })], 7)[0]
    ).toMatchObject({ killmailId: 42, hash: 'abc', ownShipTypeId: 22456 });
  });

  it('leaves them out when zKillboard does not send them', () => {
    const [kill] = parseKillHistory([entry({})], 7);
    expect('killmailId' in kill).toBe(false);
    expect('hash' in kill).toBe(false);
  });
});
