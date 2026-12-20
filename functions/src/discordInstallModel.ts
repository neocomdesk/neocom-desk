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
