import { getValidAccessToken } from '@/auth/session';
import type { CallableAction } from '../../../functions/src/callableManifest';

export type DiscordRole = 'corpMember' | 'guestMiner' | 'public';

export interface DiscordLinkPreview {
  discordName: string;
  guildName: string;
  expiresAt: number;
}

export interface DiscordLinkResult {
  guildName: string;
  role: DiscordRole;
  renamed: boolean;
  roleSet: boolean;
  apply: { corporationId: number; invite: string | null } | null;
}

export type DiscordDmKind = 'lateNotice' | 'srp';

export const DISCORD_DM_KINDS: readonly DiscordDmKind[] = ['lateNotice', 'srp'];

export type DiscordDmOff = Record<DiscordDmKind, boolean>;

export interface MyDiscordLink {
  guildId: string;
  guildName: string;
  role: DiscordRole;
  linkedAt: number;
  dmOff: DiscordDmOff;
}

export interface DiscordLinkBackend {
  preview(token: string): Promise<DiscordLinkPreview>;
  link(characterId: number, token: string): Promise<DiscordLinkResult>;
  listMine(characterId: number): Promise<MyDiscordLink[]>;
  unlink(characterId: number, guildId: string): Promise<void>;
  setDmOff(
    characterId: number,
    guildId: string,
    kind: DiscordDmKind,
    off: boolean
  ): Promise<DiscordDmOff>;
}

async function route<Out>(
  name: CallableAction<'corpTaxBook'>,
  data: Record<string, unknown>,
  characterId: number | undefined
): Promise<Out> {
  const { callRouted } = await import('@/sync/routedCallable');
  return callRouted<Record<string, unknown>, Out>(name, data, characterId);
}

async function signedIn<Out>(
  characterId: number,
  name: CallableAction<'corpTaxBook'>,
  data: Record<string, unknown>
): Promise<Out> {
  const accessToken = await getValidAccessToken(characterId);
  const { ensureSignedIn } = await import('@/sync/syncAuth');
  await ensureSignedIn(characterId);
  return route<Out>(name, { ...data, accessToken }, characterId);
}

const firebaseBackend: DiscordLinkBackend = {
  preview: (token) => route('previewDiscordLinkCallable', { token }, undefined),
  link: (characterId, token) => signedIn(characterId, 'linkDiscordAccountCallable', { token }),
  listMine: (characterId) => signedIn(characterId, 'listMyDiscordLinksCallable', {}),
  unlink: (characterId, guildId) =>
    signedIn(characterId, 'unlinkDiscordAccountCallable', { guildId }),
  setDmOff: (characterId, guildId, kind, off) =>
    signedIn(characterId, 'setDiscordDmOffCallable', { guildId, kind, off }),
};

export function guildLabel(guildName: string, t: (key: string) => string): string {
  return guildName || t('discord.link.unnamedServer');
}

let override: DiscordLinkBackend | null = null;

export function setDiscordLinkBackend(backend: DiscordLinkBackend | null): void {
  override = backend;
}

export function discordLinkBackend(): DiscordLinkBackend {
  return override ?? firebaseBackend;
}
