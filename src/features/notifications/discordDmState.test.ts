// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DM_EVENT_IDS,
  discordDmEvents,
  hasDiscordDm,
  rememberDiscordDmEvents,
} from './discordDmState';

beforeEach(() => localStorage.clear());

describe('Discord DM choices on this device', () => {
  it('offers only kinds the server can time or watch', () => {
    expect(DM_EVENT_IDS).toContain('industryJobComplete');
    expect(DM_EVENT_IDS).toContain('priceZoneEntered');
    expect(DM_EVENT_IDS).not.toContain('eveNotification');
    expect(DM_EVENT_IDS).not.toContain('marketOrderUndercut');
  });

  it('remembers kinds per Character and forgets them when emptied', () => {
    rememberDiscordDmEvents(10, ['industryJobComplete']);
    expect(hasDiscordDm()).toBe(true);
    expect([...discordDmEvents(10)]).toEqual(['industryJobComplete']);
    expect(discordDmEvents(11).size).toBe(0);
    rememberDiscordDmEvents(10, []);
    expect(hasDiscordDm()).toBe(false);
  });

  it('ignores a damaged store', () => {
    localStorage.setItem('neocom.discordDm', '{');
    expect(discordDmEvents(10).size).toBe(0);
  });
});
