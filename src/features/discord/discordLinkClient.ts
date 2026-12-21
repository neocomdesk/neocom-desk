import { getValidAccessToken } from '@/auth/session';
import { callSignedIn } from '@/sync/signedInCallable';
import type { CallableAction } from '../../../functions/src/callableManifest';
import type {
  DiscordLinkPreview,
  DiscordLinkResult,
  DmKind,
  MyDiscordLink,
} from '../../../functions/src/discordInstallModel';

export interface DiscordLinkBackend {
  preview(token: string): Promise<DiscordLinkPreview>;
  link(characterId: number, token: string): Promise<DiscordLinkResult>;
  listMine(characterId: number): Promise<MyDiscordLink[]>;
  unlink(characterId: number, guildId: string): Promise<void>;
  setDmOff(characterId: number, guildId: string, kind: DmKind, off: boolean): Promise<void>;
}

async function signedIn<Out>(
  characterId: number,
  name: CallableAction<'corpTaxBook'>,
  data: Record<string, unknown>
): Promise<Out> {
  const accessToken = await getValidAccessToken(characterId);
  return callSignedIn(characterId, name, { ...data, accessToken });
}

async function preview(token: string): Promise<DiscordLinkPreview> {
  const { callRouted } = await import('@/sync/routedCallable');
  return callRouted<Record<string, unknown>, DiscordLinkPreview>(
    'previewDiscordLinkCallable',
    { token },
    undefined
  );
}

const firebaseBackend: DiscordLinkBackend = {
  preview,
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
