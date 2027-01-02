import { getValidAccessToken } from '@/auth/session';
import { db } from '@/db';
import { claimPlayerCharacters } from '@/features/corpTaxBook/playerApi';
import { reportFailure } from '@/observability/reportFailure';
import { callRouted } from '@/sync/routedCallable';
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
  link(characterId: number, token: string, personal?: boolean): Promise<DiscordLinkResult>;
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

const firebaseBackend: DiscordLinkBackend = {
  preview: (token) =>
    callRouted<Record<string, unknown>, DiscordLinkPreview>(
      'previewDiscordLinkCallable',
      { token },
      undefined
    ),
  link: async (characterId, token, personal) => {
    if (personal) return signedIn(characterId, 'linkDiscordAccountCallable', { token });
    try {
      const ids = (await db.characters.toCollection().primaryKeys()).filter(
        (id) => id !== characterId
      );
      await claimPlayerCharacters([characterId, ...ids], token);
    } catch (error) {
      reportFailure('sync', error);
    }
    return signedIn(characterId, 'linkDiscordAccountCallable', { token });
  },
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
