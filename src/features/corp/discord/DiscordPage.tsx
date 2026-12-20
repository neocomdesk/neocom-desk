import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailedState, PageHeader, Spinner, Toast } from '@/components/ui';
import { callableErrorReason } from '@/lib/callableError';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad, useWindowedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { DiscordInstallPatch } from '../../../../functions/src/discordInstallModel';
import { useActiveCorporationId } from '../owner';
import {
  discordAvailable,
  discordBackend,
  type DiscordGuild,
  type DiscordStarted,
} from './discordBackend';
import { DiscordNotConnected, DiscordPending, type DiscordPendingCode } from './DiscordConnect';
import { DiscordSettingsEditor } from './DiscordSettingsEditor';

export const DISCORD_POLL_MS = 5000;
const IDLE_REFRESH_MS = 60 * MINUTE_MS;
const BOT_REMOVED = 'bot-removed';

const isBotRemoved = (err: unknown) => callableErrorReason(err) === BOT_REMOVED;

export function DiscordPage() {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
  const scope =
    characterId === null || corporationId === null ? null : `${characterId}:${corporationId}`;
  const [started, setStarted] = useState<{ scope: string; value: DiscordStarted } | null>(null);
  const [notice, setNotice] = useState<{ scope: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadView = useCallback(
    () => discordBackend().get(characterId ?? 0, corporationId ?? 0),
    [characterId, corporationId]
  );
  const startedHere = started !== null && started.scope === scope ? started.value : null;
  const [pollUntil, setPollUntil] = useState(0);
  const now = useTicker(pollUntil > 0 ? 1000 : MINUTE_MS);
  const polling = now < pollUntil;
  const view = useWindowedLoad(scope, loadView, polling ? DISCORD_POLL_MS : IDLE_REFRESH_MS);
  const install = view.data?.install ?? null;

  const serverPending = view.data?.pending ?? null;
  const pending: DiscordPendingCode | null =
    install !== null
      ? null
      : startedHere
        ? startedHere
        : serverPending
          ? { ...serverPending, installUrl: null }
          : null;
  const pendingUntil = pending?.expiresAt ?? 0;
  if (pollUntil !== pendingUntil) setPollUntil(pendingUntil);
  const reload = view.retry;

  const botLeft = useCallback(
    (server: string) => {
      if (scope !== null)
        setNotice({ scope, text: t('corp.discord.connected.botLeft', { server }) });
      reload();
    },
    [scope, t, reload]
  );

  const serverName = install?.guildName ?? t('corp.discord.connected.unnamedServer');
  const guildKey = install === null || scope === null ? null : `${scope}:${install.guildId}`;
  const loadGuild = useCallback(
    (): Promise<DiscordGuild | typeof BOT_REMOVED> =>
      discordBackend()
        .guild(characterId ?? 0, corporationId ?? 0)
        .catch((err: unknown) => {
          if (!isBotRemoved(err)) throw err;
          botLeft(serverName);
          return BOT_REMOVED;
        }),
    [characterId, corporationId, botLeft, serverName]
  );
  const guild = useKeyedLoad(guildKey, loadGuild);

  const start = async () => {
    if (characterId === null || corporationId === null || scope === null) return;
    const value = await discordBackend().start(characterId, corporationId);
    setNotice(null);
    setStarted({ scope, value });
  };
  const save = async (patch: DiscordInstallPatch) => {
    if (characterId === null || corporationId === null) return;
    try {
      await discordBackend().save(characterId, corporationId, patch);
    } catch (err) {
      if (isBotRemoved(err)) botLeft(serverName);
      throw err;
    }
    setToast(t('corp.discord.connected.saved'));
    reload();
  };
  const remove = async () => {
    if (characterId === null || corporationId === null) return;
    await discordBackend().remove(characterId, corporationId);
    setStarted(null);
    setToast(t('corp.discord.connected.removed'));
    reload();
  };

  let body;
  if (view.status === 'failed') {
    body = <LoadFailedState title={t('corp.discord.loadFailed')} onRetry={view.retry} />;
  } else if (view.status !== 'ready') {
    body = <Spinner block="page" label={t('common.loading')} />;
  } else if (install !== null) {
    body = (
      <DiscordSettingsEditor
        key={install.updatedAt}
        install={install}
        guild={
          guild.status === 'ready' && guild.data !== BOT_REMOVED
            ? { status: 'ready', data: guild.data, retry: guild.retry }
            : { status: guild.status === 'failed' ? 'failed' : 'loading', retry: guild.retry }
        }
        onSave={save}
        onRemove={remove}
      />
    );
  } else if (pending !== null) {
    body = <DiscordPending key={pending.code} pending={pending} now={now} onNewCode={start} />;
  } else {
    body = (
      <DiscordNotConnected
        available={discordAvailable()}
        notice={notice !== null && notice.scope === scope ? notice.text : null}
        onStart={start}
      />
    );
  }

  return (
    <div className="mx-auto grid max-w-page gap-4">
      <PageHeader title={t('corp.discord.title')} />
      {body}
      {toast && <Toast message={toast} tone="success" onClose={() => setToast(null)} />}
    </div>
  );
}
