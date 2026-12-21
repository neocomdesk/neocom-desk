import { describe, expect, it } from 'vitest';
import { opsReply, popsReply, rsvpReply, srpReply, taxReply } from './discordMemberCommands.js';

const URL = 'https://neocomdesk.com';
const AT = Date.parse('2026-12-21T19:00:00Z');

describe('taxReply', () => {
  it('says what the pilot owes and since when', () => {
    const text = taxReply({ keepsBook: true, owed: 12_300_000, oldest: '2026-12-01' }, URL);
    expect(text).toContain('12.3M ISK');
    expect(text).toContain('unpaid since 2026-12-01');
    expect(text).toContain(`${URL}/mining/tax`);
  });

  it('covers a paid-up pilot and a corporation without a book', () => {
    expect(taxReply({ keepsBook: true, owed: 0, oldest: null }, URL)).toContain('no moon tax');
    expect(taxReply({ keepsBook: false, owed: 0, oldest: null }, URL)).toContain(
      'does not keep its moon tax'
    );
  });
});

describe('srpReply', () => {
  it('lists open claims with their state', () => {
    const text = srpReply(
      [
        { characterName: 'Pilot @everyone', state: 'approved', killedAt: AT, amount: 50e6 },
        { characterName: 'Alt', state: 'pending', killedAt: null, amount: null },
      ],
      URL
    );
    expect(text).toContain('Approved, not paid yet, 50.0M ISK');
    expect(text).toContain('Alt: Waiting for review');
    expect(text).not.toContain('@');
  });

  it('says when there are none', () => {
    expect(srpReply([], URL)).toContain('no open SRP claims');
  });
});

describe('popsReply', () => {
  it('lists arrivals as Discord timestamps', () => {
    const text = popsReply([AT], URL);
    expect(text).toContain(`<t:${AT / 1000}:F>`);
    expect(text).toContain(`${URL}/corp/moons`);
  });

  it('caps the list at ten', () => {
    const text = popsReply(
      Array.from({ length: 12 }, (_, i) => AT + i),
      URL
    );
    expect(text).toContain('and 2 more');
  });

  it('covers no pops and no book', () => {
    expect(popsReply([], URL)).toContain('No moon pops');
    expect(popsReply(null, URL)).toContain('does not keep its moons');
  });
});

describe('opsReply', () => {
  it('lists ops with links and defused names', () => {
    const text = opsReply([{ id: 'op1', name: '**Roam**', type: 'combat', startsAt: AT }], URL);
    expect(text).toContain('**Roam** · combat');
    expect(text).toContain(`${URL}/fleets/op1`);
    expect(opsReply([], URL)).toContain('No Fleet Ops');
  });
});

describe('rsvpReply', () => {
  it('answers each outcome', () => {
    expect(rsvpReply('coming', 'answered', 'u')).toBe('You are down as coming.');
    expect(rsvpReply('maybe', 'answered', 'u')).toBe('You are down as maybe.');
    expect(rsvpReply('no', 'removed', 'u')).toBe('Your sign-up is removed.');
    expect(rsvpReply('no', 'no-sign-up', 'u')).toBe('You were not signed up.');
    expect(rsvpReply('coming', 'no-sign-up', 'u')).toContain('Pick your ship');
    expect(rsvpReply('coming', 'over', 'u')).toBe('This Fleet Op is over.');
  });
});
