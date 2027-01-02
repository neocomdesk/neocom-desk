import { getValidAccessToken } from '@/auth/session';
import { scheduleProjectionRebuild } from '@/features/notifications/projectionRebuildScheduler';
import { DM_EVENT_IDS, rememberDiscordDmEvents } from '@/features/notifications/discordDmState';
import type { NotificationEventId } from '@/features/notifications/events';
import { callSignedIn } from '@/sync/signedInCallable';
import type { CallableAction } from '../../../functions/src/callableManifest';
import type {
  DiscordAlertsState,
  DiscordDmCheck,
} from '../../../functions/src/discordInstallModel';

export interface DiscordAlertsBackend {
  read(characterId: number): Promise<DiscordAlertsState>;
  save(characterId: number, events: ReadonlySet<NotificationEventId>): Promise<void>;
  test(characterId: number): Promise<DiscordDmCheck>;
  unlink(characterId: number): Promise<void>;
}

async function signedIn<Out>(
  characterId: number,
  name: CallableAction<'corpTaxBook'>
): Promise<Out> {
  const accessToken = await getValidAccessToken(characterId);
  return callSignedIn(characterId, name, { accessToken });
}

const firebaseBackend: DiscordAlertsBackend = {
  read: async (characterId) => {
    const state = await signedIn<DiscordAlertsState>(characterId, 'getDiscordAlertsCallable');
    rememberDiscordDmEvents(
      characterId,
      state.linked ? DM_EVENT_IDS.filter((id) => state.events.includes(id)) : []
    );
    return state;
  },
  save: async (characterId, events) => {
    const { saveDiscordDm } = await import('@/features/notifications/discordDmUpload');
    await saveDiscordDm(characterId, events);
    rememberDiscordDmEvents(characterId, events);
    scheduleProjectionRebuild(Promise.resolve());
  },
  test: (characterId) => signedIn(characterId, 'testDiscordDmCallable'),
  unlink: async (characterId) => {
    await signedIn(characterId, 'unlinkDiscordAlertsCallable');
    rememberDiscordDmEvents(characterId, []);
  },
};

let override: DiscordAlertsBackend | null = null;

export function setDiscordAlertsBackend(backend: DiscordAlertsBackend | null): void {
  override = backend;
}

export function discordAlertsBackend(): DiscordAlertsBackend {
  return override ?? firebaseBackend;
}

export function addDiscordAppUrl(
  applicationId: string | undefined = import.meta.env.VITE_DISCORD_APPLICATION_ID
): string | null {
  return applicationId
    ? `https://discord.com/oauth2/authorize?client_id=${applicationId}&integration_type=1&scope=applications.commands`
    : null;
}
