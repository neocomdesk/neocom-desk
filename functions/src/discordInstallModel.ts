export const DISCORD_FEEDS = ['officer', 'structures', 'pops', 'fleetOps', 'kills'] as const;
export type DiscordFeed = (typeof DISCORD_FEEDS)[number];

export const DISCORD_ROLE_KEYS = ['corpMember', 'guestMiner', 'public'] as const;
export type DiscordRoleKey = (typeof DISCORD_ROLE_KEYS)[number];

export const DISCORD_FEATURES = ['vettingInvite', 'popOre'] as const;
export type DiscordFeature = (typeof DISCORD_FEATURES)[number];
export type DiscordFeatures = Record<DiscordFeature, boolean>;

export const DEFAULT_DISCORD_FEATURES: DiscordFeatures = { vettingInvite: true, popOre: false };

export const DM_KINDS = ['lateNotice', 'srp'] as const;
export type DmKind = (typeof DM_KINDS)[number];
export type DmOff = Record<DmKind, boolean>;

const SNOWFLAKE = /^[0-9]{15,25}$/;

export const isSnowflake = (value: unknown): value is string =>
  typeof value === 'string' && SNOWFLAKE.test(value);

export const DISCORD_ERROR_REASONS = [
  'already-installed',
  'bot-removed',
  'bot-lacks-permission',
  'duplicate-role',
  'no-install',
  'not-in-server',
  'role-required',
  'missing-scope',
  'wrong-corp',
  'token-mismatch',
  'token-required',
] as const;
export type DiscordErrorReason = (typeof DISCORD_ERROR_REASONS)[number];

export interface DiscordInstall {
  guildId: string;
  applicationId: string;
  corporationId: number;
  channels: Partial<Record<DiscordFeed, string>>;
  roles: Partial<Record<DiscordRoleKey, string>>;
  features: DiscordFeatures;
  startedBy: { characterId: number; name: string };
  guildName?: string;
  vettingInviteCode?: string;
  connectedByDiscordUserId: string;
  connectedAt: number;
  updatedAt: number;
}

export interface DiscordInstallPatch {
  channels?: Partial<Record<DiscordFeed, string | null>>;
  roles?: Partial<Record<DiscordRoleKey, string | null>>;
  features?: Partial<DiscordFeatures>;
}

export interface DiscordInstallView {
  install: DiscordInstall | null;
  pending: { code: string; expiresAt: number } | null;
}

export interface DiscordStarted {
  code: string;
  expiresAt: number;
  installUrl: string;
}

export interface DiscordGuildItem {
  id: string;
  name: string;
}

export interface DiscordGuildLists {
  channels: DiscordGuildItem[];
  roles: DiscordGuildItem[];
}

export interface DiscordLinkPreview {
  personal?: true;
  discordName: string;
  guildName: string;
  expiresAt: number;
}

export interface DiscordAlertsState {
  recipient: { name: string; personal: boolean } | null;
  accounts: { guildId: string; name: string; receives: boolean }[];
  events: string[];
  refused: boolean;
  stored: boolean;
}

export interface DiscordDmCheck {
  delivered: boolean;
}

export interface DiscordAlertsSaved {
  events: string[];
}

export type DiscordLinkResult = DiscordServerLinkResult | { personal: DiscordDmCheck };

export interface DiscordServerLinkResult {
  guildName: string;
  role: DiscordRoleKey;
  renamed: boolean;
  roleSet: boolean;
  apply: { corporationId: number; invite: string | null } | null;
}

export interface MyDiscordLink {
  guildId: string;
  guildName: string;
  role: DiscordRoleKey;
  linkedAt: number;
  dmOff: DmOff;
}
