import { isSyncConfigured } from '@/app/syncStatus';
import { getValidAccessToken } from '@/auth/session';
import { callSignedIn } from '@/sync/signedInCallable';
import type { CallableAction } from '../../../../functions/src/callableManifest';
import type {
  DiscordInstall,
  DiscordInstallPatch,
} from '../../../../functions/src/discordInstallModel';
import type { DiscordGuildItem } from './discordSettingsForm';

export interface DiscordInstallView {
  install: DiscordInstall | null;
  pending: { code: string; expiresAt: number } | null;
}

export interface DiscordStarted {
  code: string;
  expiresAt: number;
  installUrl: string;
}

export interface DiscordGuild {
  channels: DiscordGuildItem[];
  roles: DiscordGuildItem[];
}

export interface DiscordBackend {
  get: (characterId: number, corporationId: number) => Promise<DiscordInstallView>;
  start: (characterId: number, corporationId: number) => Promise<DiscordStarted>;
  guild: (characterId: number, corporationId: number) => Promise<DiscordGuild>;
  save: (
    characterId: number,
    corporationId: number,
    patch: DiscordInstallPatch
  ) => Promise<DiscordInstall>;
  remove: (characterId: number, corporationId: number) => Promise<void>;
}

async function call<Out>(
  characterId: number,
  corporationId: number,
  name: CallableAction,
  data: Record<string, unknown> = {}
): Promise<Out> {
  const accessToken = await getValidAccessToken(characterId);
  return callSignedIn(characterId, name, { ...data, corporationId, accessToken });
}

const client: DiscordBackend = {
  get: (characterId, corporationId) =>
    call(characterId, corporationId, 'getDiscordInstallCallable'),
  start: (characterId, corporationId) =>
    call(characterId, corporationId, 'startDiscordInstallCallable', {
      applicationId: discordApplicationId(),
    }),
  guild: (characterId, corporationId) =>
    call(characterId, corporationId, 'listDiscordGuildCallable'),
  save: (characterId, corporationId, patch) =>
    call(characterId, corporationId, 'saveDiscordInstallCallable', { patch }),
  remove: (characterId, corporationId) =>
    call(characterId, corporationId, 'removeDiscordInstallCallable'),
};

let override: DiscordBackend | null = null;

export function setDiscordBackendOverride(backend: DiscordBackend | null): void {
  override = backend;
}

export const discordBackend = (): DiscordBackend => override ?? client;

export function discordApplicationId(
  raw: unknown = import.meta.env.VITE_DISCORD_APPLICATION_ID
): string | null {
  const id = typeof raw === 'string' ? raw.trim() : '';
  return id ? id : null;
}

export const discordAvailable = (): boolean =>
  override !== null || (isSyncConfigured() && discordApplicationId() !== null);
