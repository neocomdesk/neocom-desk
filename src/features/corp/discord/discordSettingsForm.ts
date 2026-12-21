import {
  DISCORD_ERROR_REASONS,
  DISCORD_FEATURES,
  DISCORD_FEEDS,
  DISCORD_ROLE_KEYS,
  type DiscordFeatures,
  type DiscordGuildItem,
  type DiscordErrorReason,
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

const fill = <K extends string>(keys: readonly K[], saved: Partial<Record<K, string>>) =>
  Object.fromEntries(keys.map((key) => [key, saved[key] ?? null])) as Record<K, string | null>;

export function formFromInstall(install: DiscordInstall): DiscordSettingsForm {
  return {
    channels: fill(DISCORD_FEEDS, install.channels),
    roles: fill(DISCORD_ROLE_KEYS, install.roles),
    features: { ...install.features },
  };
}

function changed<K extends string, V>(
  keys: readonly K[],
  next: Record<K, V>,
  saved: Partial<Record<K, V>>
): Partial<Record<K, V>> | undefined {
  const out: Partial<Record<K, V>> = {};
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
  const features = changed(DISCORD_FEATURES, form.features, install.features);
  if (channels) patch.channels = channels;
  if (roles) patch.roles = roles;
  if (features) patch.features = features;
  return patch;
}

export function hasDuplicateRoles(form: DiscordSettingsForm): boolean {
  const ids = Object.values(form.roles).filter((id): id is string => id !== null);
  return new Set(ids).size !== ids.length;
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

const isKnownReason = (reason: string | null): reason is DiscordErrorReason =>
  (DISCORD_ERROR_REASONS as readonly (string | null)[]).includes(reason);

export const discordErrorKey = (reason: string | null): string =>
  isKnownReason(reason) ? `corp.discord.errors.${reason}` : 'corp.discord.errors.generic';
