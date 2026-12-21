import { describe, expect, it } from 'vitest';
import {
  DISCORD_NICK_MAX,
  decideDiscordRole,
  discordNick,
  roleChanges,
} from './discordLinkRoles.js';

describe('decideDiscordRole', () => {
  it('gives the corp role when any proven Character is in the corporation', () => {
    expect(decideDiscordRole({ inCorporation: true, minedHere: false })).toBe('corpMember');
    expect(decideDiscordRole({ inCorporation: true, minedHere: true })).toBe('corpMember');
  });

  it('gives Guest Miner to an outsider who mined at the refineries, else Public', () => {
    expect(decideDiscordRole({ inCorporation: false, minedHere: true })).toBe('guestMiner');
    expect(decideDiscordRole({ inCorporation: false, minedHere: false })).toBe('public');
  });
});

describe('discordNick', () => {
  it('keeps a short name and cuts a long one to 32 characters', () => {
    expect(discordNick('Ripley')).toBe('Ripley');
    const long = 'A'.repeat(40);
    expect(discordNick(long)).toHaveLength(DISCORD_NICK_MAX);
  });

  it('cuts by character, never through a surrogate pair', () => {
    const name = `${'B'.repeat(31)}😀😀`;
    expect([...discordNick(name)]).toHaveLength(32);
    expect(discordNick(name).endsWith('😀')).toBe(true);
  });
});

describe('roleChanges', () => {
  const roles = { corpMember: '1', guestMiner: '2', public: '3' };

  it('adds the chosen mapped role and removes the other mapped ones', () => {
    expect(roleChanges(roles, 'guestMiner')).toEqual({ add: ['2'], remove: ['1', '3'] });
  });

  it('skips roles the server has not mapped, and removes all on unlink', () => {
    expect(roleChanges({ public: '3' }, 'corpMember')).toEqual({ add: [], remove: ['3'] });
    expect(roleChanges(roles, null)).toEqual({ add: [], remove: ['1', '2', '3'] });
  });
});
