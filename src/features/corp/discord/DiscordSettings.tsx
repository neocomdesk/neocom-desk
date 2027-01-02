import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailedState, Spinner, Toast } from '@/components/ui';
import { callableErrorReason } from '@/lib/callableError';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type {
  DiscordErrorReason,
  DiscordInstallPatch,
} from '../../../../functions/src/discordInstallModel';
import { discordAvailable, discordBackend } from './discordBackend';
import { DiscordNotConnected, DiscordPending } from './DiscordConnect';
import { DiscordSettingsEditor } from './DiscordSettingsEditor';
import { useDiscordInstall } from './useDiscordInstall';

const BOT_REMOVED: DiscordErrorReason = 'bot-removed';

const isBotRemoved = (err: unknown) => callableErrorReason(err) === BOT_REMOVED;

export function DiscordSettings({
  characterId,
  corporationId,
}: {
  characterId: number;
  corporationId: number;
}) {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const load = useCallback(
    () => discordBackend().get(characterId, corporationId),
    [characterId, corporationId]
  );
  const discord = useDiscordInstall(`discord-install:${characterId}:${corporationId}`, load);
  const { install, pending, now, forget } = discord;

  const serverName = install?.guildName ?? t('corp.discord.connected.unnamedServer');
  const botLeft = useCallback(() => {
    setNotice(t('corp.discord.connected.botLeft', { server: serverName }));
    forget();
  }, [t, serverName, forget]);

  const loadGuild = useCallback(
    () =>
      discordBackend()
        .guild(characterId, corporationId)
        .catch((err: unknown) => {
          if (isBotRemoved(err)) botLeft();
          throw err;
        }),
    [characterId, corporationId, botLeft]
  );
  const guild = useKeyedLoad(install === null ? null : install.guildId, loadGuild);

  const start = async () => {
    discord.started(await discordBackend().start(characterId, corporationId));
    setNotice(null);
  };
  const save = async (patch: DiscordInstallPatch) => {
    try {
      discord.adopt(await discordBackend().save(characterId, corporationId, patch));
    } catch (err) {
      if (isBotRemoved(err)) botLeft();
      throw err;
    }
    setToast(t('corp.discord.connected.saved'));
  };
  const remove = async () => {
    await discordBackend().remove(characterId, corporationId);
    setToast(t('corp.discord.connected.removed'));
    forget();
  };

  let body;
  if (discord.status === 'failed') {
    body = <LoadFailedState title={t('corp.discord.loadFailed')} onRetry={discord.reload} />;
  } else if (discord.status === 'loading') {
    body = <Spinner block="panel" label={t('common.loading')} />;
  } else if (install !== null) {
    body = (
      <DiscordSettingsEditor
        key={install.updatedAt}
        install={install}
        serverName={serverName}
        guild={guild}
        onSave={save}
        onRemove={remove}
      />
    );
  } else if (pending !== null) {
    body = <DiscordPending key={pending.code} pending={pending} now={now} onNewCode={start} />;
  } else {
    body = <DiscordNotConnected available={discordAvailable()} notice={notice} onStart={start} />;
  }

  return (
    <>
      {body}
      {toast && <Toast message={toast} tone="success" onClose={() => setToast(null)} />}
    </>
  );
}
