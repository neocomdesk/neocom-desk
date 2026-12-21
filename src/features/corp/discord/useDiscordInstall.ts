import { useCallback, useState } from 'react';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import type { DiscordInstall } from '../../../../functions/src/discordInstallModel';
import { discordBackend, type DiscordInstallView, type DiscordStarted } from './discordBackend';
import type { DiscordPendingCode } from './DiscordConnect';

export const DISCORD_POLL_MS = 5000;
const IDLE_REFRESH_MS = 60 * MINUTE_MS;

const sameInstall = (a: DiscordInstall | null, b: DiscordInstall | null) =>
  a !== null && b !== null && a.guildId === b.guildId && a.updatedAt === b.updatedAt;

function newer(saved: DiscordInstall | null, loaded: DiscordInstall | null) {
  return saved !== null &&
    loaded !== null &&
    saved.guildId === loaded.guildId &&
    saved.updatedAt > loaded.updatedAt
    ? saved
    : loaded;
}

export function useDiscordInstall(characterId: number, corporationId: number) {
  const [started, setStarted] = useState<DiscordStarted | null>(null);
  const [saved, setSaved] = useState<DiscordInstall | null>(null);
  const [dropped, setDropped] = useState<DiscordInstall | null>(null);
  const [lastView, setLastView] = useState<DiscordInstallView | null>(null);
  const [pollDeadline, setPollDeadline] = useState(0);
  const now = useTicker(pollDeadline > 0 ? 1000 : MINUTE_MS);

  const load = useCallback(
    () => discordBackend().get(characterId, corporationId),
    [characterId, corporationId]
  );
  const view = useWindowedLoad(
    'discord-install',
    load,
    now < pollDeadline ? DISCORD_POLL_MS : IDLE_REFRESH_MS
  );
  if (view.status === 'ready' && view.data !== lastView) setLastView(view.data);
  const data = view.status === 'ready' ? view.data : lastView;

  const shown = newer(saved, data?.install ?? null);
  const install = sameInstall(shown, dropped) ? null : shown;
  const pending: DiscordPendingCode | null =
    install !== null
      ? null
      : (started ?? (data?.pending ? { ...data.pending, installUrl: null } : null));
  const deadline = pending !== null && pending.expiresAt > now ? pending.expiresAt : 0;
  if (pollDeadline !== deadline) setPollDeadline(deadline);

  const reload = view.retry;
  const forget = useCallback(() => {
    setStarted(null);
    setSaved(null);
    setDropped(shown);
    reload();
  }, [shown, reload]);

  const status = data !== null ? 'ready' : view.status === 'failed' ? 'failed' : 'loading';
  return {
    status,
    install,
    pending,
    now,
    reload,
    forget,
    started: setStarted,
    adopt: setSaved,
  } as const;
}
