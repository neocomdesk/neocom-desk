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
import type { DiscordMessage } from './discordFormat.js';

const URL = 'https://neocomdesk.com';
const READY = Date.parse('2026-12-21T10:00:00Z');
const DECAY = Date.parse('2026-12-21T13:00:00Z');

const shown = (message: DiscordMessage) => {
  const [embed] = message.embeds;
  return { embed, fields: Object.fromEntries(embed.fields.map((f) => [f.name, f.value])) };
};

describe('popMessage', () => {
  const facts = (valueIsk: number | null) => ({
    moon: 'Efa IV - Moon 2',
    autoFractureAt: DECAY,
    ore: { names: ['Bitumens', 'Coesite'], valueIsk, typeId: 45492 },
  });

  it('titles the card with the moon and links the schedule from the card only', () => {
    const message = popMessage({ moon: 'Efa IV - Moon 2', autoFractureAt: DECAY, ore: null }, URL);
    const { embed, fields } = shown(message);
    expect(message.content).toBe('Moon pop: Efa IV - Moon 2 ready to fracture');
    expect(embed.title).toBe('Efa IV - Moon 2');
    expect(embed.url).toBe(`${URL}/corp/moons`);
    expect(embed.description).toBe(
      `**Ready to fracture** · breaks up by itself <t:${DECAY / 1000}:f> (<t:${DECAY / 1000}:R>)`
    );
    expect(fields).toEqual({});
    expect(embed.thumbnail).toBeUndefined();
  });

  it('shows ores, their value and an ore icon only when given', () => {
    const { embed, fields } = shown(popMessage(facts(1_234_000_000), URL));
    expect(fields.Ore).toBe('Bitumens, Coesite');
    expect(fields['Estimated value']).toBe('1.23B ISK (Jita sell)');
    expect(embed.thumbnail).toEqual({
      url: 'https://images.evetech.net/types/45492/icon?size=128',
    });
    expect(JSON.stringify(popMessage(facts(null), URL))).not.toMatch(/ISK/);
  });

  it('defuses mentions and markdown in names', () => {
    const text = JSON.stringify(
      popMessage({ moon: '@everyone **x**', autoFractureAt: DECAY, ore: null }, URL)
    );
    expect(text).not.toContain('@');
    expect(text).not.toContain('**x');
  });
});

const roam = {
  opId: 'abc',
  name: 'Roam',
  type: 'combat',
  startsAt: READY,
  formUp: 'Efa',
  bossName: 'Boss Pilot',
  hulls: ['Caracal', 'Osprey'],
  hullTypeId: 621,
  srp: true,
};

describe('fleetOpMessage', () => {
  it('shows the op on the card and keeps the bare link out of the text', () => {
    const message = fleetOpMessage(roam, URL);
    const { embed, fields } = shown(message);
    expect(message.content).toBe('New Fleet Op: Roam');
    expect(embed.title).toBe('Roam');
    expect(embed.url).toBe(`${URL}/fleets/abc`);
    expect(embed.description).toBe(
      `**Combat fleet** · <t:${READY / 1000}:F> (<t:${READY / 1000}:R>)`
    );
    expect(embed.color).toBe(0xe5534b);
    expect(fields).toEqual({
      'Form up': 'Efa',
      FC: 'Boss Pilot',
      SRP: 'Offered',
      Fits: 'Caracal, Osprey',
    });
    expect(embed.fields.map((f) => f.inline)).toEqual([true, true, true, false]);
    expect(embed.thumbnail).toEqual({
      url: 'https://images.evetech.net/types/621/render?size=128',
    });
  });

  it('never sends an empty field or a thumbnail without a hull', () => {
    const bare = { ...roam, formUp: '', bossName: '', hulls: [], hullTypeId: null, srp: false };
    const { embed, fields } = shown(fleetOpMessage(bare, URL));
    expect(Object.keys(fields)).toEqual([]);
    expect(embed.fields.every((f) => f.value !== '')).toBe(true);
    expect(embed.thumbnail).toBeUndefined();
  });

  it('counts the hulls it has no room to list', () => {
    const hulls = Array.from({ length: 14 }, (_, i) => `Hull ${i}`);
    expect(shown(fleetOpMessage({ ...roam, hulls }, URL)).fields.Fits).toContain('+4 more');
  });

  it('defuses mentions in the name, form-up and boss', () => {
    const text = JSON.stringify(
      fleetOpMessage({ ...roam, name: '@everyone', formUp: '@here', bossName: '<@1>' }, URL)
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
  it('counts down to the start and carries the same card', () => {
    const message = fleetOpStartMessage(roam, URL);
    expect(message.content).toBe(`Roam starts <t:${READY / 1000}:R>`);
    expect(message.embeds).toEqual(fleetOpMessage(roam, URL).embeds);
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
