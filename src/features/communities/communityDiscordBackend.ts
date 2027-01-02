import { isSyncConfigured } from '@/app/syncStatus';
import { discordApplicationId } from '@/features/corp/discord/discordBackend';
import { callSignedIn } from '@/sync/signedInCallable';
import type { CallableAction } from '../../../functions/src/callableManifest';
import type {
  DiscordCommunityInstallView,
  DiscordCommunityPatch,
  DiscordCommunityView,
} from '../../../functions/src/discordCommunityModel';
import type { DiscordGuildLists, DiscordStarted } from '../../../functions/src/discordInstallModel';

export interface CommunityDiscordBackend {
  get: (characterId: number, communityId: string) => Promise<DiscordCommunityView>;
  start: (characterId: number, communityId: string) => Promise<DiscordStarted>;
  guild: (characterId: number, communityId: string) => Promise<DiscordGuildLists>;
  save: (
    characterId: number,
    communityId: string,
    patch: DiscordCommunityPatch
  ) => Promise<DiscordCommunityInstallView>;
  remove: (characterId: number, communityId: string) => Promise<void>;
}

const call = <Out>(
  characterId: number,
  communityId: string,
  name: CallableAction<'community'>,
  data: Record<string, unknown> = {}
): Promise<Out> => callSignedIn(characterId, name, { ...data, communityId });

const client: CommunityDiscordBackend = {
  get: (characterId, communityId) => call(characterId, communityId, 'getCommunityDiscordCallable'),
  start: (characterId, communityId) =>
    call(characterId, communityId, 'startCommunityDiscordCallable', {
      applicationId: discordApplicationId(),
    }),
  guild: (characterId, communityId) =>
    call(characterId, communityId, 'listCommunityDiscordGuildCallable'),
  save: (characterId, communityId, patch) =>
    call(characterId, communityId, 'saveCommunityDiscordCallable', { patch }),
  remove: (characterId, communityId) =>
    call(characterId, communityId, 'removeCommunityDiscordCallable'),
};

let override: CommunityDiscordBackend | null = null;

export function setCommunityDiscordBackendOverride(backend: CommunityDiscordBackend | null): void {
  override = backend;
}

export const communityDiscordBackend = (): CommunityDiscordBackend => override ?? client;

export const communityDiscordAvailable = (): boolean =>
  override !== null || (isSyncConfigured() && discordApplicationId() !== null);
