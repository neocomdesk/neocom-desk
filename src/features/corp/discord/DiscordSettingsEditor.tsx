import { useId, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  Button,
  Field,
  Fields,
  FieldsHeading,
  LoadFailedState,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  UnsavedChangesBar,
} from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DiscordCommand, DiscordCommandList } from '@/features/discord/DiscordCommandList';
import { ActionResult, CheckboxField } from '@/features/settings/settingsFields';
import { callableErrorReason } from '@/lib/callableError';
import { formatDateOnly } from '@/lib/timestamp';
import type { AsyncLoad } from '@/lib/useAsyncLoad';
import {
  DISCORD_FEATURES,
  DISCORD_FEEDS,
  DISCORD_ROLE_KEYS,
  type DiscordGuildItem,
  type DiscordGuildLists,
  type DiscordInstall,
  type DiscordInstallPatch,
} from '../../../../functions/src/discordInstallModel';
import {
  discordErrorKey,
  formFromInstall,
  formIsDirty,
  hasDuplicateRoles,
  formToPatch,
  pickerItems,
  type DiscordSettingsForm,
} from './discordSettingsForm';

const NONE = '__none';
const STEP_MARKUP = { cmd: <DiscordCommand />, b: <strong className="font-semibold" /> };
const MEMBER_STEPS = [
  { titleKey: 'corp.discord.members.orderTitle', bodyKey: 'corp.discord.members.order' },
  { titleKey: 'corp.discord.members.postTitle', bodyKey: 'corp.discord.members.post' },
  { titleKey: 'corp.discord.members.announceTitle', bodyKey: 'corp.discord.members.announce' },
] as const;

function Picker({
  id,
  value,
  items,
  prefix,
  missingLabel,
  onChange,
}: {
  id: string;
  value: string | null;
  items: readonly DiscordGuildItem[];
  prefix: string;
  missingLabel: string;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select value={value ?? NONE} onValueChange={(next) => onChange(next === NONE ? null : next)}>
      <SelectTrigger id={id} className="w-full sm:w-72">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{t('corp.discord.connected.none')}</SelectItem>
        {pickerItems(items, value).map((item) => (
          <SelectItem key={item.id} value={item.id}>
            {item.missing ? missingLabel : `${prefix}${item.name}`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export interface DiscordSettingsEditorProps {
  install: DiscordInstall;
  serverName: string;
  guild: AsyncLoad<DiscordGuildLists>;
  onSave: (patch: DiscordInstallPatch) => Promise<void>;
  onRemove: () => Promise<void>;
}

export function DiscordSettingsEditor({
  install,
  serverName,
  guild,
  onSave,
  onRemove,
}: DiscordSettingsEditorProps) {
  const { t } = useTranslation();
  const uid = useId();
  const [draft, setDraft] = useState<DiscordSettingsForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const form = draft ?? formFromInstall(install);
  const dirty = formIsDirty(form, install);
  const edit = (next: DiscordSettingsForm) => {
    setSaveFailed(null);
    setDraft(next);
  };

  const save = async () => {
    if (saving) return;
    if (hasDuplicateRoles(form)) {
      setSaveFailed(t(discordErrorKey('duplicate-role')));
      return;
    }
    setSaving(true);
    setSaveFailed(null);
    try {
      await onSave(formToPatch(form, install));
      setDraft(null);
    } catch (err) {
      setSaveFailed(t(discordErrorKey(callableErrorReason(err))));
    } finally {
      setSaving(false);
    }
  };

  const channels = guild.data?.channels ?? [];
  const roles = guild.data?.roles ?? [];

  return (
    <>
      <Panel
        title={serverName}
        meta={t('corp.discord.connected.since', {
          date: formatDateOnly(new Date(install.connectedAt)),
          name: install.startedBy.name,
        })}
        wrapMeta
        actions={
          <Button size="sm" variant="danger" onClick={() => setConfirming(true)}>
            {t('corp.discord.connected.remove')}
          </Button>
        }
      >
        {guild.status === 'failed' ? (
          <LoadFailedState title={t('corp.discord.connected.guildFailed')} onRetry={guild.retry} />
        ) : guild.status !== 'ready' ? (
          <Spinner block="panel" label={t('common.loading')} />
        ) : (
          <Fields variant="form">
            <FieldsHeading>{t('corp.discord.connected.channels')}</FieldsHeading>
            {DISCORD_FEEDS.map((feed) => (
              <Field
                key={feed}
                label={t(`corp.discord.feeds.${feed}`)}
                htmlFor={`${uid}-channel-${feed}`}
                note={t(`corp.discord.feedHints.${feed}`)}
              >
                <Picker
                  id={`${uid}-channel-${feed}`}
                  value={form.channels[feed]}
                  items={channels}
                  prefix="#"
                  missingLabel={t('corp.discord.connected.missingChannel')}
                  onChange={(value) =>
                    edit({ ...form, channels: { ...form.channels, [feed]: value } })
                  }
                />
              </Field>
            ))}
            <FieldsHeading>{t('corp.discord.connected.roles')}</FieldsHeading>
            {DISCORD_ROLE_KEYS.map((role) => (
              <Field
                key={role}
                label={t(`corp.discord.roleNames.${role}`)}
                htmlFor={`${uid}-role-${role}`}
                note={t(`corp.discord.roleHints.${role}`)}
              >
                <Picker
                  id={`${uid}-role-${role}`}
                  value={form.roles[role]}
                  items={roles}
                  prefix="@"
                  missingLabel={t('corp.discord.connected.missingRole')}
                  onChange={(value) => edit({ ...form, roles: { ...form.roles, [role]: value } })}
                />
              </Field>
            ))}
            <FieldsHeading>{t('corp.discord.connected.features')}</FieldsHeading>
            {DISCORD_FEATURES.map((feature) => (
              <CheckboxField
                key={feature}
                id={`${uid}-feature-${feature}`}
                label={t(`corp.discord.featureNames.${feature}`)}
                hint={t(`corp.discord.featureHints.${feature}`)}
                checked={form.features[feature]}
                onChange={() =>
                  edit({
                    ...form,
                    features: { ...form.features, [feature]: !form.features[feature] },
                  })
                }
              />
            ))}
          </Fields>
        )}
      </Panel>
      <Panel title={t('corp.discord.members.title')} className="mt-4">
        <p className="text-sm text-text-dim">{t('corp.discord.members.intro')}</p>
        <ol className="mt-3 space-y-3 text-sm">
          {MEMBER_STEPS.map(({ titleKey, bodyKey }, index) => (
            <li key={titleKey} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-contrast"
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{t(titleKey)}</p>
                <p className="mt-0.5 leading-relaxed text-text-dim">
                  <Trans i18nKey={bodyKey} components={STEP_MARKUP} />
                </p>
              </div>
            </li>
          ))}
        </ol>
        <h3 className="mt-4 mb-2 border-t border-line pt-3 text-sm font-semibold">
          {t('corp.discord.members.commandsTitle')}
        </h3>
        <div className="text-sm">
          <DiscordCommandList />
        </div>
      </Panel>
      {dirty && (
        <UnsavedChangesBar
          message={t('corp.discord.connected.unsaved')}
          discardLabel={t('corp.discord.connected.discard')}
          saveLabel={t('corp.discord.connected.save')}
          onDiscard={() => {
            setSaveFailed(null);
            setDraft(null);
          }}
          onSave={() => void save()}
          saving={saving}
        >
          {saveFailed && <ActionResult kind="error">{saveFailed}</ActionResult>}
        </UnsavedChangesBar>
      )}
      <ConfirmDialog
        open={confirming}
        title={t('corp.discord.connected.removeTitle', { server: serverName })}
        body={t('corp.discord.connected.removeBody')}
        actionLabel={t('corp.discord.connected.remove')}
        onConfirm={onRemove}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
