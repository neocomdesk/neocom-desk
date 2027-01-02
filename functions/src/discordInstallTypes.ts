import { HttpsError } from 'firebase-functions/v2/https';
import { isPlainRecord } from './guards.js';
import {
  DISCORD_FEATURES,
  DISCORD_FEEDS,
  DISCORD_ROLE_KEYS,
  isSnowflake,
  type DiscordInstall,
  type DiscordInstallPatch,
} from './discordInstallModel.js';

export const DISCORD_INSTALL_COLLECTION = 'discord';
export const DISCORD_INSTALL_DOC = 'install';
export const DISCORD_GUILDS = 'discordGuilds';
export const DISCORD_CLAIMS = 'discordInstallClaims';
export const DISCORD_LINKS = 'discordLinks';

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

export function strictMap<K extends string>(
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

export function strictFlags<K extends string>(
  value: unknown,
  field: string,
  keys: readonly K[]
): Partial<Record<K, boolean>> {
  if (!isPlainRecord(value)) {
    throw new HttpsError('invalid-argument', `${field} must be an object`);
  }
  for (const [key, raw] of Object.entries(value)) {
    if (!(keys as readonly string[]).includes(key)) {
      throw new HttpsError('invalid-argument', `${field}.${key} is not a setting`);
    }
    if (typeof raw !== 'boolean') {
      throw new HttpsError('invalid-argument', `${field}.${key} must be true or false`);
    }
  }
  return value as Partial<Record<K, boolean>>;
}

export function settingGroups(data: unknown, groups: readonly string[]): Record<string, unknown> {
  if (!isPlainRecord(data)) throw new HttpsError('invalid-argument', 'patch must be an object');
  for (const key of Object.keys(data)) {
    if (!groups.includes(key)) {
      throw new HttpsError('invalid-argument', `${key} is not a setting group`);
    }
  }
  return data;
}

export function parseDiscordInstallPatch(input: unknown): DiscordInstallPatch {
  const data = settingGroups(input, ['channels', 'roles', 'features']);
  const patch: DiscordInstallPatch = {};
  if (data.channels !== undefined)
    patch.channels = strictMap(data.channels, 'channels', DISCORD_FEEDS);
  if (data.roles !== undefined) patch.roles = strictMap(data.roles, 'roles', DISCORD_ROLE_KEYS);
  if (data.features !== undefined) {
    patch.features = strictFlags(data.features, 'features', DISCORD_FEATURES);
  }
  return patch;
}

export function mergeMap<K extends string>(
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
  const roles = mergeMap(install.roles, patch.roles);
  const roleIds = Object.values(roles);
  if (new Set(roleIds).size !== roleIds.length) {
    throw new HttpsError('invalid-argument', 'One Discord role can hold only one setting', {
      reason: 'duplicate-role',
    });
  }
  const { vettingInviteCode, ...rest } = install;
  const reopened = patch.features?.vettingInvite === true && !install.features.vettingInvite;
  return {
    ...rest,
    ...(vettingInviteCode !== undefined && !reopened ? { vettingInviteCode } : {}),
    channels: mergeMap(install.channels, patch.channels),
    roles,
    features: { ...install.features, ...patch.features },
    updatedAt: now,
  };
}

export function patchedIds(patch: DiscordInstallPatch): { channels: string[]; roles: string[] } {
  const ids = (m: Record<string, string | null> | undefined) =>
    Object.values(m ?? {}).filter((v): v is string => v !== null);
  return { channels: ids(patch.channels), roles: ids(patch.roles) };
}
