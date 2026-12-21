import { describe, expect, it } from 'vitest';
import {
  digestMessage,
  fleetOpMessage,
  fleetOpStartMessage,
  parseRsvpId,
  popMessage,
  rsvpComponents,
  type DigestFacts,
} from './discordPostMessages.js';

const URL = 'https://neocomdesk.com';
const READY = Date.parse('2026-12-21T10:00:00Z');
const DECAY = Date.parse('2026-12-21T13:00:00Z');

describe('popMessage', () => {
  it('names the moon with Discord timestamps and a schedule link', () => {
    const text = popMessage(
      { moon: 'Efa IV - Moon 2', autoFractureAt: DECAY, ore: null, oreValueIsk: null },
      URL
    );
    expect(text).toContain('Efa IV - Moon 2');
    expect(text).toContain(`<t:${DECAY / 1000}:R>`);
    expect(text).toContain(`${URL}/corp/moons`);
    expect(text).not.toContain('Ore:');
  });

  it('lists ore names and their value only when given', () => {
    const facts = { moon: 'M', autoFractureAt: DECAY, ore: ['Bitumens', 'Coesite'] };
    const text = popMessage({ ...facts, oreValueIsk: 1_234_000_000 }, URL);
    expect(text).toContain('Ore: Bitumens, Coesite');
    expect(text).toContain('Estimated ore value: 1.23B ISK (Jita sell)');
    expect(popMessage({ ...facts, oreValueIsk: null }, URL)).not.toMatch(/ISK/);
  });

  it('defuses mentions and markdown in names', () => {
    const text = popMessage(
      { moon: '@everyone **x**', autoFractureAt: DECAY, ore: null, oreValueIsk: null },
      URL
    );
    expect(text).not.toContain('@');
    expect(text).not.toContain('**');
  });
});

describe('fleetOpMessage', () => {
  it('shows the op, start, form-up and link', () => {
    const text = fleetOpMessage(
      { opId: 'abc', name: 'Roam', type: 'combat', startsAt: READY, formUp: 'Efa' },
      URL
    );
    expect(text).toContain('**Roam** · combat');
    expect(text).toContain(`<t:${READY / 1000}:F>`);
    expect(text).toContain('Form up: Efa');
    expect(text).toContain(`${URL}/fleets/abc`);
  });

  it('defuses mentions in the name and form-up', () => {
    const text = fleetOpMessage(
      { opId: 'a', name: '@everyone', type: 'other', startsAt: READY, formUp: '@here' },
      URL
    );
    expect(text).not.toContain('@');
  });
});

describe('RSVP buttons', () => {
  it('round-trips each button id', () => {
    const [row] = rsvpComponents('op-1') as {
      components: { custom_id: string; label: string }[];
    }[];
    expect(row.components.map((b) => b.label)).toEqual(['Coming', 'Maybe', 'Not coming']);
    expect(row.components.map((b) => parseRsvpId(b.custom_id))).toEqual([
      { opId: 'op-1', answer: 'coming' },
      { opId: 'op-1', answer: 'maybe' },
      { opId: 'op-1', answer: 'no' },
    ]);
  });

  it('rejects ids that are not RSVP buttons', () => {
    expect(parseRsvpId('discordLink')).toBeNull();
    expect(parseRsvpId('rsvp:op-1:yes')).toBeNull();
    expect(parseRsvpId('rsvp::coming')).toBeNull();
    expect(parseRsvpId('rsvp:a/b:coming')).toBeNull();
    expect(parseRsvpId(undefined)).toBeNull();
  });
});

describe('fleetOpStartMessage', () => {
  it('counts down to the start and links the op', () => {
    const text = fleetOpStartMessage(
      { opId: 'op1', name: 'Roam', type: 'combat', startsAt: READY, formUp: 'Efa' },
      URL
    );
    expect(text).toContain(`<t:${READY / 1000}:R>`);
    expect(text).toContain('Form up: Efa');
    expect(text).toContain(`${URL}/fleets/op1`);
  });
});

describe('digestMessage', () => {
  const facts: DigestFacts = {
    linkedMembers: 12,
    memberCount: 40,
    lateTax: { members: 3, days: 14 },
    srp: { pending: 2, approved: 1 },
    fuelStructures: 1,
    ops: { count: 4, pilots: 23 },
  };

  it('gives counts and links, never names or amounts', () => {
    const text = digestMessage(facts, URL);
    expect(text).toContain('28 corp members have not linked a Character (12 of 40 linked)');
    expect(text).toContain(
      `Moon tax: 3 corp members owe tax older than 14 days. ${URL}/corp/moons`
    );
    expect(text).toContain('2 to review, 1 approved and unpaid');
    expect(text).toContain('Fuel: 1 structure reported low or out this week');
    expect(text).toContain('4 ops, 23 pilots');
    expect(text).not.toMatch(/ISK/);
  });

  it('leaves out what the corporation does not use', () => {
    const text = digestMessage({ ...facts, memberCount: null, lateTax: null, srp: null }, URL);
    expect(text).toContain('12 corp members have linked a Character.');
    expect(text).not.toContain('Moon tax');
    expect(text).not.toContain('SRP');
  });

  it('says fuel is not tracked rather than zero when no structures channel is set', () => {
    const text = digestMessage({ ...facts, fuelStructures: null }, URL);
    expect(text).toContain('Fuel: not tracked. Pick a structures channel to track it.');
    expect(text).not.toContain('0 structures');
  });
});
