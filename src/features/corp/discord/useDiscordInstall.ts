import { useCallback, useState } from 'react';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import type { DiscordStarted } from '../../../../functions/src/discordInstallModel';
import type { DiscordPendingCode } from './DiscordConnect';

export const DISCORD_POLL_MS = 5000;
const IDLE_REFRESH_MS = 60 * MINUTE_MS;

interface InstallStamp {
  guildId: string;
  updatedAt: number;
}

export interface DiscordViewOf<I> {
  install: I | null;
  pending: { code: string; expiresAt: number } | null;
}

const sameInstall = (a: InstallStamp | null, b: InstallStamp | null) =>
  a !== null && b !== null && a.guildId === b.guildId && a.updatedAt === b.updatedAt;

function newer<I extends InstallStamp>(saved: I | null, loaded: I | null) {
  return saved !== null &&
    loaded !== null &&
    saved.guildId === loaded.guildId &&
    saved.updatedAt > loaded.updatedAt
    ? saved
    : loaded;
}

export function useDiscordInstall<I extends InstallStamp>(
  key: string,
  load: () => Promise<DiscordViewOf<I>>
) {
  const [started, setStarted] = useState<DiscordStarted | null>(null);
  const [saved, setSaved] = useState<I | null>(null);
  const [dropped, setDropped] = useState<I | null>(null);
  const [lastView, setLastView] = useState<DiscordViewOf<I> | null>(null);
  const [pollDeadline, setPollDeadline] = useState(0);
  const now = useTicker(pollDeadline > 0 ? 1000 : MINUTE_MS);

  const view = useWindowedLoad(key, load, now < pollDeadline ? DISCORD_POLL_MS : IDLE_REFRESH_MS);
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
