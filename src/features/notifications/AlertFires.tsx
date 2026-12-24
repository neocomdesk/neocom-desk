import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IconButton, textActionClassName } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { type NotificationFeedRecord } from '@/db';
import { formatAge } from '@/lib/age';
import { CharacterBand } from './CharacterBand';
import { firesByCharacter } from './alertSections';
import type { AlertTypeGroup } from './alertGroups';
import { bodyLines, bodyOnOneLine, dedupeCharacterName } from './notificationBody';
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
      const { head, rest: detail } = bodyLines(body);
      const fired = new Date(fire.firedAt);
      return (
        <li
          key={fire.id}
          data-fire-id={fire.id}
          className="flex min-h-9 items-start gap-x-2 border-b border-line py-1 pr-3.5 pl-7 last:border-b-0 md:min-h-0"
        >
          <div className="min-w-0 flex-1 self-center">
            <Link
              to={fireUrl(fire)}
              onClick={() => onNavigate(fire)}
              className="block rounded-xs font-semibold hover:underline"
            >
              {head}
            </Link>
            <span className="block overflow-hidden text-xs text-text-dim">
              <span className="-ml-3 flex flex-wrap">
                {detail !== '' && <span className="pl-3">{detail}</span>}
                <time
                  dateTime={fired.toISOString()}
                  className="relative pl-3 whitespace-nowrap tabular-nums before:absolute before:left-1 before:content-['·']"
                >
                  {formatAge(Math.max(0, now - fire.firedAt), t)}
                </time>
              </span>
            </span>
          </div>
          <IconButton
            icon={<Icon.Done />}
            label={t('alerts.panel.dismissFire', { body: bodyOnOneLine(body) })}
            variant="plain"
            size="row"
            onClick={() => onDismiss(ordered, ordered.indexOf(fire))}
            className="shrink-0"
          />
        </li>
      );
    });

  return (
    <div className="border-t border-line">
      {split.length > 1 ? (
        split.map((part) => (
          <div key={part.characterId}>
            <CharacterBand name={nameOf(part.characterId)} count={part.entries.length} />
            <ul aria-label={nameOf(part.characterId)}>
              {rows(part.entries.filter((fire) => onPage.has(fire)))}
            </ul>
          </div>
        ))
      ) : (
        <ul>{rows(page)}</ul>
      )}
      {shown < group.count && (
        <div className="py-1.5 pl-7">
          <button type="button" className={textActionClassName()} onClick={onShowMore}>
            {t('alerts.panel.showMore', { count: Math.min(FIRES_PAGE, group.count - shown) })}
          </button>
        </div>
      )}
    </div>
  );
}
