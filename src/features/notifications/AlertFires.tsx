import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IconButton, textActionClassName } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { type NotificationFeedRecord } from '@/db';
import { CharacterLink } from '@/features/entities';
import { formatAge } from '@/lib/age';
import { firesByCharacter } from './alertSections';
import type { AlertTypeGroup } from './alertGroups';
import { dedupeCharacterName } from './notificationBody';
import { FIRES_PAGE, fireUrl } from './fires';

export function AlertFires({
  group,
  shown,
  now,
  nameOf,
  onShowMore,
  onNavigate,
  onDismiss,
}: {
  group: AlertTypeGroup;
  shown: number;
  now: number;
  nameOf: (characterId: number) => string;
  onShowMore: () => void;
  onNavigate: (fire: NotificationFeedRecord) => void;
  onDismiss: (ordered: readonly NotificationFeedRecord[], fireIndex: number) => void;
}) {
  const { t } = useTranslation();
  const split = firesByCharacter(group.entries);
  const ordered = split.flatMap((part) => part.entries);
  const page = ordered.slice(0, shown);
  const onPage = new Set(page);

  const rows = (fires: readonly NotificationFeedRecord[]) =>
    fires.map((fire) => {
      const body = dedupeCharacterName(fire.body, nameOf(fire.characterId));
      const fired = new Date(fire.firedAt);
      return (
        <li
          key={fire.id}
          data-fire-id={fire.id}
          className="flex items-start gap-x-2 border-b border-line py-1 last:border-b-0 min-h-9 md:min-h-0"
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 self-center">
            <Link
              to={fireUrl(fire)}
              onClick={() => onNavigate(fire)}
              className="min-w-0 flex-1 basis-48 rounded-xs text-xs text-text-dim hover:text-text hover:underline"
            >
              {body}
            </Link>
            <time
              dateTime={fired.toISOString()}
              className="shrink-0 text-[0.6875rem] tabular-nums text-text-dim"
            >
              {formatAge(Math.max(0, now - fire.firedAt), t)}
            </time>
          </div>
          <IconButton
            icon={<Icon.Done />}
            label={t('alerts.panel.dismissFire', { body })}
            variant="plain"
            size="row"
            onClick={() => onDismiss(ordered, ordered.indexOf(fire))}
            className="shrink-0"
          />
        </li>
      );
    });

  return (
    <div className="mr-3.5 ml-10 border-t border-line">
      {split.length > 1 ? (
        split.map((part) => (
          <div key={part.characterId}>
            <h4 className="pt-1.5 text-xs font-medium">
              <CharacterLink id={part.characterId}>{nameOf(part.characterId)}</CharacterLink>
              <span className="text-text-dim">
                {' · '}
                {part.entries.length}
              </span>
            </h4>
            <ul aria-label={nameOf(part.characterId)}>
              {rows(part.entries.filter((fire) => onPage.has(fire)))}
            </ul>
          </div>
        ))
      ) : (
        <ul>{rows(page)}</ul>
      )}
      {shown < group.count && (
        <div className="py-1.5">
          <button type="button" className={textActionClassName()} onClick={onShowMore}>
            {t('alerts.panel.showMore', { count: Math.min(FIRES_PAGE, group.count - shown) })}
          </button>
        </div>
      )}
    </div>
  );
}
