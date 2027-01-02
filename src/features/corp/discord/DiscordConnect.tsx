import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, buttonClassName, Panel, Spinner } from '@/components/ui';
import { Well } from '@/components/ui/Well';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { ActionResult, SettingsHint } from '@/features/settings/settingsFields';
import { callableErrorReason } from '@/lib/callableError';
import { writeToClipboard } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import { formatSeconds } from '@/lib/duration';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { discordErrorKey } from './discordSettingsForm';

type DiscordOwner = 'corp' | 'community';

const OWNER_COPY = {
  corp: {
    bare: false,
    body: 'corp.discord.connect.body',
    needs: 'corp.discord.connect.needs',
    addBotHint: 'corp.discord.pending.addBotHint',
  },
  community: {
    bare: true,
    body: 'communities.discord.body',
    needs: 'communities.discord.needs',
    addBotHint: 'communities.discord.addBotHint',
  },
} as const;

function Frame({
  owner,
  title,
  meta,
  children,
}: {
  owner: DiscordOwner;
  title: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  if (!OWNER_COPY[owner].bare) {
    return (
      <Panel title={title} meta={meta}>
        {children}
      </Panel>
    );
  }
  return (
    <div className="grid gap-3">
      {meta && <p className="text-xs text-text-dim">{meta}</p>}
      {children}
    </div>
  );
}

export interface DiscordPendingCode {
  code: string;
  expiresAt: number;
  installUrl: string | null;
}

function useStart(onStart: () => Promise<void>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onStart();
    } catch (err) {
      const reason = callableErrorReason(err);
      setError(
        reason === null ? t('corp.discord.connect.startFailed') : t(discordErrorKey(reason))
      );
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, start };
}

export function DiscordNotConnected({
  available,
  notice,
  onStart,
  owner = 'corp',
}: {
  owner?: DiscordOwner;
  available: boolean;
  notice: string | null;
  onStart: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { busy, error, start } = useStart(onStart);
  return (
    <Frame owner={owner} title={t('corp.discord.connect.title')}>
      <div className="grid max-w-2xl gap-3 text-sm">
        {notice && <Well tone="warning">{notice}</Well>}
        <p>{t(OWNER_COPY[owner].body)}</p>
        <SettingsHint>{t(OWNER_COPY[owner].needs)}</SettingsHint>
        {available ? (
          <div>
            <Button
              variant="primary"
              className="max-sm:w-full"
              loading={busy}
              onClick={() => void start()}
            >
              {t('corp.discord.connect.start')}
            </Button>
          </div>
        ) : (
          <SettingsHint>{t('corp.discord.unavailable')}</SettingsHint>
        )}
        {error && <ActionResult kind="error">{error}</ActionResult>}
      </div>
    </Frame>
  );
}

function Step({
  index,
  title,
  current,
  children,
}: {
  index: number;
  title: string;
  current: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cx('grid gap-2 border-l-2 pl-3', current ? 'border-accent' : 'border-transparent')}
    >
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
        {index}. {title}
      </h3>
      {children}
    </section>
  );
}

export function DiscordPending({
  pending,
  now,
  onNewCode,
  owner = 'corp',
}: {
  owner?: DiscordOwner;
  pending: DiscordPendingCode;
  now: number;
  onNewCode: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [botAdded, setBotAdded] = useState(false);
  const { copied, flash } = useCopyFeedback<'copied' | 'copyFailed'>(2000);
  const { busy, error, start } = useStart(onNewCode);
  const left = Math.max(0, Math.ceil((pending.expiresAt - now) / 1000));
  const expired = left === 0;
  const command = t('corp.discord.pending.command', { code: pending.code });
  const copy = () =>
    void writeToClipboard(command).then(
      () => flash('copied'),
      () => flash('copyFailed')
    );
  const newCode = (
    <Button
      variant={expired ? 'primary' : 'ghost'}
      size="sm"
      loading={busy}
      onClick={() => void start()}
    >
      {t('corp.discord.pending.newCode')}
    </Button>
  );

  if (expired) {
    return (
      <Frame owner={owner} title={t('corp.discord.connect.title')}>
        <div className="grid max-w-2xl gap-3 text-sm">
          <p>{t('corp.discord.pending.expired')}</p>
          <div>{newCode}</div>
          {error && <ActionResult kind="error">{error}</ActionResult>}
        </div>
      </Frame>
    );
  }

  const step1Current = pending.installUrl !== null && !botAdded;
  return (
    <Frame
      owner={owner}
      title={t('corp.discord.connect.title')}
      meta={
        <span className="tabular-nums">
          {t('corp.discord.pending.expiresIn', { time: formatSeconds(left) })}
        </span>
      }
    >
      <div className="grid max-w-2xl gap-5">
        <Step index={1} title={t('corp.discord.pending.addBotTitle')} current={step1Current}>
          {pending.installUrl === null ? (
            <div className="flex flex-wrap items-center gap-2">
              <SettingsHint>{t('corp.discord.pending.addBotResume')}</SettingsHint>
              {newCode}
            </div>
          ) : (
            <>
              <SettingsHint>{t(OWNER_COPY[owner].addBotHint)}</SettingsHint>
              <div>
                <ExternalLink
                  href={pending.installUrl}
                  variant="bare"
                  className={buttonClassName({
                    variant: step1Current ? 'primary' : 'ghost',
                    size: 'sm',
                  })}
                  onClick={() => setBotAdded(true)}
                >
                  {t('corp.discord.pending.addBot')}
                </ExternalLink>
              </div>
            </>
          )}
        </Step>
        <Step index={2} title={t('corp.discord.pending.runTitle')} current={!step1Current}>
          <SettingsHint>{t('corp.discord.pending.runHint')}</SettingsHint>
          <div className="flex flex-wrap items-center gap-2">
            <Well className="min-w-0 font-mono text-sm break-all select-all">
              <code>{command}</code>
            </Well>
            <Button variant={step1Current ? 'ghost' : 'primary'} size="sm" onClick={copy}>
              {copied === 'copied'
                ? t('corp.discord.pending.copied')
                : copied === 'copyFailed'
                  ? t('corp.discord.pending.copyFailed')
                  : t('corp.discord.pending.copy')}
            </Button>
          </div>
        </Step>
        <div className="flex flex-wrap items-center gap-3 text-xs text-text-dim">
          <Spinner size="sm" label={t('corp.discord.pending.waiting')} showLabel />
          {pending.installUrl !== null && newCode}
        </div>
        {error && <ActionResult kind="error">{error}</ActionResult>}
      </div>
    </Frame>
  );
}
