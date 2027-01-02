import { useCallback, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Field,
  Fields,
  FieldsHeading,
  LoadFailedState,
  Spinner,
  Toast,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Well } from '@/components/ui/Well';
import { DiscordNotConnected, DiscordPending } from '@/features/corp/discord/DiscordConnect';
import { DiscordPicker } from '@/features/corp/discord/DiscordPicker';
import { discordErrorKey } from '@/features/corp/discord/discordSettingsForm';
import { useDiscordInstall } from '@/features/corp/discord/useDiscordInstall';
import { ActionResult } from '@/features/settings/settingsFields';
import { callableErrorReason } from '@/lib/callableError';
import { cx } from '@/lib/cx';
import { formatDateOnly } from '@/lib/timestamp';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import {
  DISCORD_COMMUNITY_FEEDS,
  DISCORD_COMMUNITY_OPTIONS,
  type DiscordCommunityInstallView,
  type DiscordCommunityPatch,
} from '../../../functions/src/discordCommunityModel';
import type { DiscordGuildLists } from '../../../functions/src/discordInstallModel';
import { communityDiscordAvailable, communityDiscordBackend } from './communityDiscordBackend';

function Editor({
  install,
  guild,
  onSave,
  onRemove,
  onDirty,
}: {
  onDirty: (dirty: boolean) => void;
  install: DiscordCommunityInstallView;
  guild: AsyncLoad<DiscordGuildLists>;
  onSave: (patch: DiscordCommunityPatch) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const [draft, setDraft] = useState<DiscordCommunityPatch>({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const serverName = install.guildName ?? t('corp.discord.connected.unnamedServer');
  const options = { ...install.options, ...draft.options };
  const channelOf = (feed: (typeof DISCORD_COMMUNITY_FEEDS)[number]) => {
    const picked = draft.channels?.[feed];
    return picked === undefined ? (install.channels[feed] ?? null) : picked;
  };
  const dirty =
    DISCORD_COMMUNITY_FEEDS.some((feed) => channelOf(feed) !== (install.channels[feed] ?? null)) ||
    DISCORD_COMMUNITY_OPTIONS.some((option) => options[option] !== install.options[option]);

  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  const edit = (next: DiscordCommunityPatch) => {
    setFailed(null);
    setDraft(next);
  };

  const save = async () => {
    setSaving(true);
    setFailed(null);
    try {
      await onSave(draft);
    } catch (err) {
      setFailed(t(discordErrorKey(callableErrorReason(err))));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-3">
      <div>
        <h3 className="text-sm font-semibold break-words">{serverName}</h3>
        <p className="text-xs text-text-dim">
          {t('corp.discord.connected.since', {
            date: formatDateOnly(new Date(install.connectedAt)),
            name: install.connectedByName,
          })}
        </p>
      </div>
      <Well tone="warning" className="text-sm">
        {install.paused
          ? t('communities.discord.paused', { name: install.connectedByName })
          : t('communities.discord.readers')}
      </Well>
      {guild.status === 'failed' ? (
        <LoadFailedState title={t('corp.discord.connected.guildFailed')} onRetry={guild.retry} />
      ) : guild.status !== 'ready' ? (
        <Spinner size="sm" label={t('common.loading')} showLabel />
      ) : (
        <Fields variant="stacked">
          <FieldsHeading>{t('corp.discord.connected.channels')}</FieldsHeading>
          {DISCORD_COMMUNITY_FEEDS.map((feed) => (
            <Field
              key={feed}
              label={t(`communities.discord.feeds.${feed}`)}
              htmlFor={`${uid}-${feed}`}
              note={feed === 'joinRequests' ? t('communities.discord.joinRequestsHint') : undefined}
            >
              <DiscordPicker
                id={`${uid}-${feed}`}
                value={channelOf(feed)}
                items={guild.data.channels}
                prefix="#"
                missingLabel={t('corp.discord.connected.missingChannel')}
                noneLabel={t('communities.discord.off')}
                onChange={(value) =>
                  edit({ ...draft, channels: { ...draft.channels, [feed]: value } })
                }
              />
            </Field>
          ))}
          <FieldsHeading>{t('communities.discord.include')}</FieldsHeading>
          <div className="grid gap-2">
            {DISCORD_COMMUNITY_OPTIONS.map((option) => (
              <label
                key={option}
                className={cx('flex items-start gap-2 text-sm', tappableRowClassName)}
              >
                <Checkbox
                  checked={options[option]}
                  onChange={() =>
                    edit({
                      ...draft,
                      options: { ...draft.options, [option]: !options[option] },
                    })
                  }
                />
                {t(`communities.discord.options.${option}`)}
              </label>
            ))}
          </div>
        </Fields>
      )}
      {failed && <ActionResult kind="error">{failed}</ActionResult>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button size="sm" variant="danger" onClick={() => setConfirming(true)}>
          {t('corp.discord.connected.remove')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={!dirty}
          loading={saving}
          onClick={() => void save()}
        >
          {t('corp.discord.connected.save')}
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title={t('corp.discord.connected.removeTitle', { server: serverName })}
        body={t('communities.discord.removeBody')}
        actionLabel={t('corp.discord.connected.remove')}
        onConfirm={onRemove}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}

export function CommunityDiscordSettings({
  characterId,
  communityId,
  onDirty,
}: {
  characterId: number;
  communityId: string;
  onDirty: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const load = useCallback(
    () => communityDiscordBackend().get(characterId, communityId),
    [characterId, communityId]
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const discord = useDiscordInstall(`discord-community:${characterId}:${communityId}`, load);
  const { install, pending, now, forget } = discord;
  const serverName = install?.guildName ?? t('corp.discord.connected.unnamedServer');
  const explainBotLeft = useCallback(
    (err: unknown) => {
      if (callableErrorReason(err) === 'bot-removed') {
        setNotice(t('corp.discord.connected.botLeft', { server: serverName }));
        forget();
      }
      throw err;
    },
    [t, serverName, forget]
  );
  const loadGuild = useCallback(
    () => communityDiscordBackend().guild(characterId, communityId).catch(explainBotLeft),
    [characterId, communityId, explainBotLeft]
  );
  const guild = useKeyedLoad(install === null ? null : install.guildId, loadGuild);

  const start = async () => {
    discord.started(await communityDiscordBackend().start(characterId, communityId));
    setNotice(null);
  };

  if (discord.status === 'failed') {
    return <LoadFailedState title={t('corp.discord.loadFailed')} onRetry={discord.reload} />;
  }
  if (discord.status === 'loading') {
    return <Spinner size="sm" label={t('common.loading')} showLabel />;
  }
  if (install !== null) {
    return (
      <>
        <Editor
          key={install.updatedAt}
          install={install}
          guild={guild}
          onDirty={onDirty}
          onSave={async (patch) => {
            discord.adopt(
              await communityDiscordBackend()
                .save(characterId, communityId, patch)
                .catch(explainBotLeft)
            );
            setSaved(true);
          }}
          onRemove={async () => {
            await communityDiscordBackend().remove(characterId, communityId);
            forget();
          }}
        />
        {saved && (
          <Toast
            message={t('corp.discord.connected.saved')}
            tone="success"
            onClose={() => setSaved(false)}
          />
        )}
      </>
    );
  }
  if (pending !== null) {
    return (
      <DiscordPending
        key={pending.code}
        owner="community"
        pending={pending}
        now={now}
        onNewCode={start}
      />
    );
  }
  return (
    <DiscordNotConnected
      owner="community"
      available={communityDiscordAvailable()}
      notice={notice}
      onStart={start}
    />
  );
}
