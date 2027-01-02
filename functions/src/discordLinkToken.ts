import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { MINUTE_MS } from './timeConstants.js';

export const DISCORD_LINK_TTL_MS = 15 * MINUTE_MS;
const KEY_INFO = 'discord-link-v1';
const KEY_BYTES = 32;

export interface DiscordLinkPayload {
  applicationId: string;
  guildId: string;
  discordUserId: string;
  discordName: string;
  guildName: string;
  expiresAt: number;
}

export const isPersonalPayload = (payload: DiscordLinkPayload): boolean => payload.guildId === '';

export type DiscordLinkRead =
  { ok: true; payload: DiscordLinkPayload } | { ok: false; reason: 'bad' | 'expired' };

export function discordLinkKey(baseKey: Buffer): Buffer {
  return Buffer.from(hkdfSync('sha256', baseKey, Buffer.alloc(0), KEY_INFO, KEY_BYTES));
}

const mac = (key: Buffer, body: string): Buffer => createHmac('sha256', key).update(body).digest();

export function signDiscordLinkToken(key: Buffer, payload: DiscordLinkPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${mac(key, body).toString('base64url')}`;
}

function readPayload(value: unknown): DiscordLinkPayload | null {
  if (!isPlainRecord(value)) return null;
  const { applicationId, guildId, discordUserId, discordName, guildName, expiresAt } = value;
  if (
    typeof applicationId !== 'string' ||
    typeof guildId !== 'string' ||
    typeof discordUserId !== 'string' ||
    typeof discordName !== 'string' ||
    typeof guildName !== 'string' ||
    !isFiniteNumber(expiresAt)
  ) {
    return null;
  }
  return { applicationId, guildId, discordUserId, discordName, guildName, expiresAt };
}

export function readDiscordLinkToken(key: Buffer, token: string, now: number): DiscordLinkRead {
  const [body, sent, extra] = token.split('.');
  if (!body || !sent || extra !== undefined) return { ok: false, reason: 'bad' };
  const expected = mac(key, body);
  const given = Buffer.from(sent, 'base64url');
  if (
    given.toString('base64url') !== sent ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected)
  ) {
    return { ok: false, reason: 'bad' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'bad' };
  }
  const payload = readPayload(parsed);
  if (!payload) return { ok: false, reason: 'bad' };
  if (payload.expiresAt <= now) return { ok: false, reason: 'expired' };
  return { ok: true, payload };
}
