import {
  DISCORD_FEEDS,
  DISCORD_ROLE_KEYS,
  type DiscordFeatures,
  type DiscordFeed,
  type DiscordInstall,
  type DiscordInstallPatch,
  type DiscordRoleKey,
} from '../../../../functions/src/discordInstallModel';

export interface DiscordSettingsForm {
  channels: Record<DiscordFeed, string | null>;
  roles: Record<DiscordRoleKey, string | null>;
  features: DiscordFeatures;
}

export interface DiscordGuildItem {
  id: string;
  name: string;
}

const fill = <K extends string>(keys: readonly K[], saved: Partial<Record<K, string>>) =>
  Object.fromEntries(keys.map((key) => [key, saved[key] ?? null])) as Record<K, string | null>;

export function formFromInstall(install: DiscordInstall): DiscordSettingsForm {
  return {
    channels: fill(DISCORD_FEEDS, install.channels),
    roles: fill(DISCORD_ROLE_KEYS, install.roles),
    features: { ...install.features },
  };
}

function changed<K extends string>(
  keys: readonly K[],
  next: Record<K, string | null>,
  saved: Partial<Record<K, string>>
): Partial<Record<K, string | null>> | undefined {
  const out: Partial<Record<K, string | null>> = {};
  for (const key of keys) if (next[key] !== (saved[key] ?? null)) out[key] = next[key];
  return Object.keys(out).length > 0 ? out : undefined;
}

export function formToPatch(
  form: DiscordSettingsForm,
  install: DiscordInstall
): DiscordInstallPatch {
  const patch: DiscordInstallPatch = {};
  const channels = changed(DISCORD_FEEDS, form.channels, install.channels);
  const roles = changed(DISCORD_ROLE_KEYS, form.roles, install.roles);
  const features: Partial<DiscordFeatures> = {};
  for (const key of ['vettingInvite', 'popOre'] as const) {
    if (form.features[key] !== install.features[key]) features[key] = form.features[key];
  }
  if (channels) patch.channels = channels;
  if (roles) patch.roles = roles;
  if (Object.keys(features).length > 0) patch.features = features;
  return patch;
}

export const formIsDirty = (form: DiscordSettingsForm, install: DiscordInstall): boolean =>
  Object.keys(formToPatch(form, install)).length > 0;

export function pickerItems(
  items: readonly DiscordGuildItem[],
  saved: string | null
): (DiscordGuildItem & { missing?: true })[] {
  if (saved === null || items.some((item) => item.id === saved)) return [...items];
  return [...items, { id: saved, name: '', missing: true }];
}

const KNOWN_REASONS = new Set([
  'already-installed',
  'bot-removed',
  'no-install',
  'not-in-server',
  'role-required',
]);

export const discordErrorKey = (reason: string | null): string =>
  reason !== null && KNOWN_REASONS.has(reason)
    ? `corp.discord.errors.${reason}`
    : 'corp.discord.errors.generic';
