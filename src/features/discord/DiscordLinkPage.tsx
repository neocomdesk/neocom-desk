import { AddDiscordAppLink } from './DiscordAlertsPanel';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  CharacterAvatar,
  EmptyState,
  EveSsoButton,
  LoadFailedState,
  NeedsConnection,
  Panel,
  Radio,
  Spinner,
} from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { InlineError } from '@/components/ui/InlineError';
import { Well } from '@/components/ui/Well';
import { inlineLinkClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { callableErrorReason } from '@/lib/callableError';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { applyPath } from '@/features/corp/vetting/vettingText';
import type {
  DiscordLinkPreview,
  DiscordLinkResult,
} from '../../../functions/src/discordInstallModel';
import { discordLinkBackend, guildLabel } from './discordLinkClient';

export interface LinkableCharacter {
  characterId: number;
  name: string;
}

type PreviewOutcome =
  { status: 'ok'; preview: DiscordLinkPreview } | { status: 'bad' | 'expired' | 'gone' };

const DEAD_REASONS: Record<string, 'bad' | 'expired' | 'gone'> = {
  'bad-link': 'bad',
  'link-expired': 'expired',
  'no-install': 'gone',
};

function deadLinkOf(err: unknown): 'bad' | 'expired' | 'gone' | null {
  return DEAD_REASONS[callableErrorReason(err) ?? ''] ?? null;
}

async function loadPreview(token: string): Promise<PreviewOutcome> {
  try {
    return { status: 'ok', preview: await discordLinkBackend().preview(token) };
  } catch (err) {
    const dead = deadLinkOf(err);
    if (dead) return { status: dead };
    throw err;
  }
}

interface DiscordLinkPageProps {
  token: string;
  characters: readonly LinkableCharacter[] | undefined;
  signingIn: boolean;
  onSignIn: () => void;
}

export function DiscordLinkPage({ token, characters, signingIn, onSignIn }: DiscordLinkPageProps) {
  const { t } = useTranslation();
  const load = useKeyedLoad(
    token,
    useCallback(() => loadPreview(token), [token])
  );

  return (
    <>
      <h1 className="text-sm font-semibold tracking-widest uppercase">{t('discord.link.title')}</h1>
      {(load.status === 'loading' || load.status === 'idle') && (
        <Spinner block="page" label={t('discord.link.loading')} />
      )}
      {load.status === 'failed' && (
        <LoadFailedState hint={t('discord.link.unavailable')} onRetry={load.retry} />
      )}
      {load.status === 'ready' && load.data.status !== 'ok' && (
        <DeadLink reason={load.data.status} />
      )}
      {load.status === 'ready' && load.data.status === 'ok' && (
        <LinkPanel
          token={token}
          preview={load.data.preview}
          characters={characters}
          signingIn={signingIn}
          onSignIn={onSignIn}
        />
      )}
    </>
  );
}

function DeadLink({ reason }: { reason: 'bad' | 'expired' | 'gone' }) {
  const { t } = useTranslation();
  return <EmptyState title={t(`discord.link.dead.${reason}`)} hint={t('discord.link.dead.hint')} />;
}

interface LinkPanelProps {
  token: string;
  preview: DiscordLinkPreview;
  characters: readonly LinkableCharacter[] | undefined;
  signingIn: boolean;
  onSignIn: () => void;
}

function LinkPanel({ token, preview, characters, signingIn, onSignIn }: LinkPanelProps) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ name: string; result: DiscordLinkResult } | null>(null);
  const guildName = guildLabel(preview.guildName, t);
  const chosen = characters?.find((c) => c.characterId === picked) ?? characters?.[0];

  if (result) {
    return (
      <LinkedPanel discordName={preview.discordName} name={result.name} result={result.result} />
    );
  }

  async function link(character: LinkableCharacter) {
    setWorking(true);
    setError(null);
    try {
      setResult({
        name: character.name,
        result: await discordLinkBackend().link(character.characterId, token, preview.personal),
      });
    } catch (err) {
      const dead = deadLinkOf(err);
      setError(t(dead ? `discord.link.dead.${dead}` : 'discord.link.failed'));
    } finally {
      setWorking(false);
    }
  }

  return (
    <Panel title={t('discord.link.panelTitle', { discordName: preview.discordName })}>
      <div className="space-y-4 text-sm">
        {(!preview.personal || characters?.length === 0) && (
          <p className="text-text-dim">
            {preview.personal
              ? t('discord.link.personal.intro', { discordName: preview.discordName })
              : t('discord.link.intro', { discordName: preview.discordName, guildName })}
          </p>
        )}
        {characters?.length === 0 && (
          <div className="flex flex-col items-start gap-2">
            <EveSsoButton
              size="large"
              pending={signingIn}
              onClick={onSignIn}
              label={t('discord.link.signIn')}
            />
            <p className="text-xs text-text-dim">{t('discord.link.signInHint')}</p>
          </div>
        )}
        {chosen && characters && (
          <>
            {characters.length > 1 && (
              <fieldset>
                <legend className="mb-1 text-xs font-semibold">{t('discord.link.pick')}</legend>
                <DividedList as="ul">
                  {characters.map((character) => (
                    <li key={character.characterId}>
                      <label
                        className={`flex items-center gap-2 px-2 py-1.5 ${tappableRowClassName}`}
                      >
                        <Radio
                          name="discord-link-character"
                          value={character.characterId}
                          checked={character.characterId === chosen.characterId}
                          disabled={working}
                          onChange={() => setPicked(character.characterId)}
                        />
                        <CharacterAvatar characterId={character.characterId} size="sm" />
                        <span className="min-w-0 flex-1 truncate">{character.name}</span>
                      </label>
                    </li>
                  ))}
                </DividedList>
              </fieldset>
            )}
            <p className="font-semibold">
              {t(preview.personal ? 'discord.link.personal.confirm' : 'discord.link.confirm', {
                discordName: preview.discordName,
                guildName,
                character: chosen.name,
              })}
            </p>
            {error && <InlineError>{error}</InlineError>}
            <div className="flex flex-wrap items-center gap-2">
              <NeedsConnection>
                <Button variant="primary" loading={working} onClick={() => void link(chosen)}>
                  {t('discord.link.action')}
                </Button>
              </NeedsConnection>
              <NeedsConnection>
                <Button onClick={onSignIn} loading={signingIn} aria-disabled={working || undefined}>
                  {t('discord.link.another')}
                </Button>
              </NeedsConnection>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

interface LinkedPanelProps {
  discordName: string;
  name: string;
  result: DiscordLinkResult;
}

export function LinkedPanel({ discordName, name, result }: LinkedPanelProps) {
  const { t } = useTranslation();
  if ('personal' in result) {
    return (
      <PersonalLinkedPanel
        discordName={discordName}
        name={name}
        delivered={result.personal.delivered}
      />
    );
  }
  const guildName = guildLabel(result.guildName, t);
  return (
    <Panel title={t('discord.linked.title')}>
      <div className="space-y-3 text-sm" role="status">
        <p>{t('discord.linked.summary', { discordName, guildName, character: name })}</p>
        <p>{t(`discord.linked.role.${result.role}`)}</p>
        {(!result.renamed || !result.roleSet) && (
          <Well tone="warning" as="p">
            {t(result.renamed ? 'discord.linked.roleFailed' : 'discord.linked.renameFailed')}
          </Well>
        )}
        {result.apply && (
          <Well tone="accent" className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{t('discord.linked.applyHint')}</span>
            <Link
              to={applyPath(result.apply.corporationId, result.apply.invite ?? undefined)}
              className={buttonClassName({ variant: 'primary', size: 'sm' })}
            >
              {t('discord.linked.apply')}
            </Link>
          </Well>
        )}
        <p className="text-xs text-text-dim">
          {t('discord.linked.unlinkHint')}{' '}
          <Link to="/settings/discord" className={inlineLinkClassName}>
            {t('discord.linked.settings')}
          </Link>
        </p>
      </div>
    </Panel>
  );
}

function PersonalLinkedPanel({
  discordName,
  name,
  delivered,
}: {
  discordName: string;
  name: string;
  delivered: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Panel title={t('discord.linked.title')}>
      <div className="space-y-3 text-sm" role="status">
        <p>{t('discord.linked.personal.summary', { discordName, character: name })}</p>
        {!delivered && (
          <Well tone="warning" as="p">
            {t('discord.linked.personal.refused')}
          </Well>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!delivered && <AddDiscordAppLink />}
          <Link
            to="/settings/discord"
            className={buttonClassName({
              variant: delivered ? 'primary' : 'ghost',
              size: 'sm',
            })}
          >
            {t(delivered ? 'discord.linked.personal.choose' : 'discord.linked.personal.test')}
          </Link>
        </div>
      </div>
    </Panel>
  );
}
