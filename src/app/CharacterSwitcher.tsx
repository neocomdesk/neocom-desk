import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  IconButton,
  NeedsConnection,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SearchInput,
} from '@/components/ui';
import { LiveNote } from '@/components/ui/LiveStatus';
import { CharacterAvatar } from '@/components/ui/CharacterAvatar';
import { Pill } from '@/components/ui/Pill';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { isEnterCommit } from '@/lib/isEnterCommit';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { COARSE_POINTER_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import {
  focusRingClassName,
  focusRingInsetClassName,
  inlineLinkClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
import {
  partitionStarredFirst,
  useStarredCharacters,
} from '@/features/character/starredCharacters';
import { useCharacterPermissionCounts } from '@/features/permissions/useCharacterPermissionCounts';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { NeedsLoginAction } from '@/features/character/NeedsLoginAction';
import { grantMissingPath } from './grantMissingPath';
import { beginAddCharacterLogin } from './loginFlow';

const SEARCH_FROM = 6;

export function CharacterSwitcher({
  className,
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const coarse = useMediaQuery(COARSE_POINTER_QUERY);
  const counts = useCharacterPermissionCounts();
  const starred = useStarredCharacters((state) => state.value);
  useHydratedStore(useStarredCharacters);
  const activeId = useActiveCharacter((state) => state.activeCharacterId);
  if (counts === undefined || counts.length < 2) return null;

  const countsById = new Map(counts.map((row) => [row.characterId, row]));
  const rows = partitionStarredFirst([...countsById.keys()], starred).flatMap(
    (characterId) => countsById.get(characterId) ?? []
  );

  const pick = (characterId: number, then?: () => void) => {
    void useActiveCharacter
      .getState()
      .setActiveCharacter(characterId)
      .then(() => then?.());
    setOpen(false);
  };

  const searchable = rows.length >= SEARCH_FROM;
  const needle = searchable ? query.trim().toLocaleLowerCase() : '';
  const matches = rows.filter((row) => row.name.toLocaleLowerCase().includes(needle));
  const noMatches = matches.length === 0 && t('fittings.yourCharacters.none');

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <IconButton
          label={t('nav.characterSwitcher')}
          variant="plain"
          className={cx('shrink-0', className)}
          icon={<Icon.AllCharacters />}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={t('nav.characterSwitcher')}
        className={cx(
          'flex max-w-[90vw] flex-col p-0',
          searchable
            ? 'h-[min(28rem,var(--radix-popover-content-available-height))] w-80'
            : 'max-h-[min(28rem,var(--radix-popover-content-available-height))] w-max min-w-56'
        )}
        onOpenAutoFocus={coarse && searchable ? (event) => event.preventDefault() : undefined}
      >
        {searchable && (
          <div className="border-b border-line p-1">
            <SearchInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (!isEnterCommit(event) || !needle || !matches[0]) return;
                event.preventDefault();
                pick(matches[0].characterId);
              }}
              placeholder={t('fittings.yourCharacters.search')}
              aria-label={t('fittings.yourCharacters.search')}
            />
          </div>
        )}
        {noMatches && <LiveNote className="px-3 py-2 text-sm text-text-dim">{noMatches}</LiveNote>}
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
          {matches.map((row) => {
            const active = row.characterId === activeId;
            return (
              <li
                key={row.characterId}
                className={cx(
                  'relative flex min-h-9 items-center gap-2 px-3 py-2',
                  rowInteractiveClassName,
                  active && 'bg-panel-2'
                )}
              >
                <button
                  type="button"
                  aria-current={active || undefined}
                  aria-label={row.name}
                  onClick={() => pick(row.characterId)}
                  className={cx('absolute inset-0', focusRingInsetClassName)}
                />
                <CharacterAvatar characterId={row.characterId} size="sm" selected={active} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{row.name}</span>
                  <button
                    type="button"
                    aria-label={t('nav.permissionsFor', {
                      granted: row.granted,
                      total: row.total,
                      name: row.name,
                    })}
                    onClick={() =>
                      pick(row.characterId, () => {
                        onNavigate?.();
                        navigate(grantMissingPath([]));
                      })
                    }
                    className={cx(
                      inlineLinkClassName,
                      'relative inline-flex min-h-6 items-center p-0 text-xs tabular-nums'
                    )}
                  >
                    {t('nav.permissionsCount', { granted: row.granted, total: row.total })}
                  </button>
                </span>
                <NeedsLoginAction
                  characterId={row.characterId}
                  name={row.name}
                  className="relative"
                />
                {active && (
                  <Pill className="pointer-events-none relative">{t('nav.characterActive')}</Pill>
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2 text-xs">
          <Link
            to="/characters"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="text-accent underline"
          >
            {t('nav.manageCharacters')}
          </Link>
          <NeedsConnection>
            <button
              type="button"
              onClick={() => void beginAddCharacterLogin('navigation')}
              className={cx(
                'rounded-xs text-accent underline aria-disabled:cursor-default aria-disabled:opacity-40',
                focusRingClassName
              )}
            >
              {t('characters.add')}
            </button>
          </NeedsConnection>
        </div>
      </PopoverContent>
    </Popover>
  );
}
