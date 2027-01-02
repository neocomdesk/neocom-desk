import type { DiscordGuildLists, DiscordStarted } from './discordInstallModel.js';

export const DISCORD_COMMUNITY_FEEDS = ['requests', 'fleetOps', 'joinRequests'] as const;
export type DiscordCommunityFeed = (typeof DISCORD_COMMUNITY_FEEDS)[number];

export const DISCORD_COMMUNITY_OPTIONS = ['pledges', 'names', 'locations'] as const;
export type DiscordCommunityOption = (typeof DISCORD_COMMUNITY_OPTIONS)[number];
export type DiscordCommunityOptions = Record<DiscordCommunityOption, boolean>;

export const DEFAULT_DISCORD_COMMUNITY_OPTIONS: DiscordCommunityOptions = {
  pledges: false,
  names: false,
  locations: false,
};

export type DiscordCommunityChannels = Partial<Record<DiscordCommunityFeed, string>>;

export interface DiscordCommunityInstallView {
  guildId: string;
  applicationId: string;
  guildName?: string;
  channels: DiscordCommunityChannels;
  options: DiscordCommunityOptions;
  connectedByName: string;
  connectedAt: number;
  updatedAt: number;
  paused: boolean;
}

export interface DiscordCommunityPatch {
  channels?: Partial<Record<DiscordCommunityFeed, string | null>>;
  options?: Partial<DiscordCommunityOptions>;
}

export interface DiscordCommunityView {
  install: DiscordCommunityInstallView | null;
  pending: { code: string; expiresAt: number } | null;
}

export type { DiscordGuildLists, DiscordStarted };
