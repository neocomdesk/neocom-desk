import { HttpsError } from 'firebase-functions/v2/https';
import { isPlainRecord } from './guards.js';

export const DISCORD_INSTALL_COLLECTION = 'discord';
export const DISCORD_INSTALL_DOC = 'install';
export const DISCORD_GUILDS = 'discordGuilds';
export const DISCORD_CLAIMS = 'discordInstallClaims';
export const DISCORD_LINKS = 'discordLinks';

export const DISCORD_FEEDS = ['officer', 'structures', 'pops', 'fleetOps', 'kills'] as const;
export type DiscordFeed = (typeof DISCORD_FEEDS)[number];

export const DISCORD_ROLE_KEYS = ['corpMember', 'guestMiner', 'public'] as const;
export type DiscordRoleKey = (typeof DISCORD_ROLE_KEYS)[number];

export interface DiscordFeatures {
  vettingInvite: boolean;
  popOre: boolean;
}

export interface DiscordInstall {
  guildId: string;
  applicationId: string;
  corporationId: number;
  channels: Partial<Record<DiscordFeed, string>>;
  roles: Partial<Record<DiscordRoleKey, string>>;
  features: DiscordFeatures;
  startedBy: { characterId: number; name: string };
  guildName?: string;
  connectedByDiscordUserId: string;
  connectedAt: number;
  updatedAt: number;
}

export interface DiscordInstallPatch {
  channels?: Partial<Record<DiscordFeed, string | null>>;
  roles?: Partial<Record<DiscordRoleKey, string | null>>;
  features?: Partial<DiscordFeatures>;
}

export interface DiscordClaim {
  corporationId: number;
  applicationId: string;
  startedBy: { characterId: number; name: string };
  createdAt: number;
  expiresAt: number;
}

export function parseApplicationId(data: unknown): string {
  const value = isPlainRecord(data) ? data.applicationId : undefined;
  if (!isSnowflake(value)) {
    throw new HttpsError('invalid-argument', 'applicationId must be a Discord id');
  }
  return value;
}

export const DEFAULT_DISCORD_FEATURES: DiscordFeatures = { vettingInvite: true, popOre: false };

const SNOWFLAKE = /^[0-9]{15,25}$/;

export const isSnowflake = (value: unknown): value is string =>
  typeof value === 'string' && SNOWFLAKE.test(value);

function strictMap<K extends string>(
  value: unknown,
  field: string,
  keys: readonly K[]
): Partial<Record<K, string | null>> {
  if (!isPlainRecord(value)) {
    throw new HttpsError('invalid-argument', `${field} must be an object`);
  }
  const out: Partial<Record<K, string | null>> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!keys.includes(key as K)) {
      throw new HttpsError('invalid-argument', `${field}.${key} is not a setting`);
    }
    if (raw !== null && !isSnowflake(raw)) {
      throw new HttpsError('invalid-argument', `${field}.${key} must be a Discord id or null`);
    }
    out[key as K] = raw;
  }
  return out;
}

export function parseDiscordInstallPatch(data: unknown): DiscordInstallPatch {
  if (!isPlainRecord(data)) throw new HttpsError('invalid-argument', 'patch must be an object');
  const patch: DiscordInstallPatch = {};
  for (const key of Object.keys(data)) {
    if (!['channels', 'roles', 'features'].includes(key)) {
      throw new HttpsError('invalid-argument', `${key} is not a setting group`);
    }
  }
  if (data.channels !== undefined)
    patch.channels = strictMap(data.channels, 'channels', DISCORD_FEEDS);
  if (data.roles !== undefined) patch.roles = strictMap(data.roles, 'roles', DISCORD_ROLE_KEYS);
  if (data.features !== undefined) {
    if (!isPlainRecord(data.features)) {
      throw new HttpsError('invalid-argument', 'features must be an object');
    }
    const features: Partial<DiscordFeatures> = {};
    for (const [key, raw] of Object.entries(data.features)) {
      if (key !== 'vettingInvite' && key !== 'popOre') {
        throw new HttpsError('invalid-argument', `features.${key} is not a setting`);
      }
      if (typeof raw !== 'boolean') {
        throw new HttpsError('invalid-argument', `features.${key} must be true or false`);
      }
      features[key] = raw;
    }
    patch.features = features;
  }
  return patch;
}

function mergeMap<K extends string>(
  current: Partial<Record<K, string>>,
  patch: Partial<Record<K, string | null>> | undefined
): Partial<Record<K, string>> {
  const next = { ...current };
  for (const [key, value] of Object.entries(patch ?? {}) as [K, string | null][]) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next;
}

export function applyDiscordInstallPatch(
  install: DiscordInstall,
  patch: DiscordInstallPatch,
  now: number
): DiscordInstall {
  return {
    ...install,
    channels: mergeMap(install.channels, patch.channels),
    roles: mergeMap(install.roles, patch.roles),
    features: { ...install.features, ...patch.features },
    updatedAt: now,
  };
}

export function patchedIds(patch: DiscordInstallPatch): { channels: string[]; roles: string[] } {
  const ids = (m: Record<string, string | null> | undefined) =>
    Object.values(m ?? {}).filter((v): v is string => v !== null);
  return { channels: ids(patch.channels), roles: ids(patch.roles) };
}
