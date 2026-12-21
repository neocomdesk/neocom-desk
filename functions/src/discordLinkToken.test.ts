import { describe, expect, it } from 'vitest';
import {
  DISCORD_LINK_TTL_MS,
  discordLinkKey,
  readDiscordLinkToken,
  signDiscordLinkToken,
  type DiscordLinkPayload,
} from './discordLinkToken.js';

const KEY = discordLinkKey(Buffer.alloc(32, 7));
const NOW = Date.parse('2026-12-20T12:00:00Z');
const PAYLOAD: DiscordLinkPayload = {
  applicationId: '1584309525375094886',
  guildId: '900000000000000001',
  discordUserId: '700000000000000001',
  discordName: 'Ripley ✦',
  guildName: 'Mining Co',
  expiresAt: NOW + DISCORD_LINK_TTL_MS,
};

describe('Discord link token', () => {
  it('reads back what it signed while it is live', () => {
    const token = signDiscordLinkToken(KEY, PAYLOAD);
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(readDiscordLinkToken(KEY, token, NOW)).toEqual({ ok: true, payload: PAYLOAD });
  });

  it('says expired once the time is up', () => {
    const token = signDiscordLinkToken(KEY, PAYLOAD);
    expect(readDiscordLinkToken(KEY, token, PAYLOAD.expiresAt)).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('refuses a changed payload, a changed signature, another key and junk', () => {
    const token = signDiscordLinkToken(KEY, PAYLOAD);
    const [body, mac] = token.split('.') as [string, string];
    const forged = Buffer.from(JSON.stringify({ ...PAYLOAD, discordUserId: '1' })).toString(
      'base64url'
    );
    const flipped = `${mac.startsWith('A') ? 'B' : 'A'}${mac.slice(1)}`;
    const padded = `${mac.slice(0, -1)}${mac.endsWith('A') ? 'B' : 'A'}`;
    const other = discordLinkKey(Buffer.alloc(32, 8));
    for (const bad of [
      `${forged}.${mac}`,
      `${body}.${flipped}`,
      `${body}.${padded}`,
      `${body}.`,
      'x',
      '',
      '.',
    ]) {
      expect(readDiscordLinkToken(KEY, bad, NOW)).toEqual({ ok: false, reason: 'bad' });
    }
    expect(readDiscordLinkToken(other, token, NOW)).toEqual({ ok: false, reason: 'bad' });
  });

  it('refuses a signed payload that is missing a field', () => {
    const token = signDiscordLinkToken(KEY, {
      ...PAYLOAD,
      guildName: undefined,
    } as unknown as DiscordLinkPayload);
    expect(readDiscordLinkToken(KEY, token, NOW)).toEqual({ ok: false, reason: 'bad' });
  });

  it('derives a key that differs from the one it came from', () => {
    const base = Buffer.alloc(32, 7);
    expect(KEY.equals(base)).toBe(false);
    expect(KEY).toHaveLength(32);
  });
});
