import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Caret, Eyebrow, textActionClassName } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatDateOnly, formatTimeOfDay } from '@/lib/timestamp';
import { type NotificationFeedRecord } from '@/db';
import { alertGroupLabel, groupAlertsByType, type AlertTypeGroup } from './alertGroups';
import { CharacterBand } from './CharacterBand';
import { groupCharacterLine } from './groupCharacters';
import { fireUrl } from './fires';
import { doneByDay, firesByCharacter } from './alertSections';
import { readFeed } from './feed';
import { doneFeedEntries } from './feedSelection';
import { bodyOnOneLine, dedupeCharacterName } from './notificationBody';

const DONE_PAGE = 10;

const doneAt = (entry: NotificationFeedRecord) => entry.dismissedAt ?? entry.firedAt;

function toggled(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

export function DoneList({
  now,
  showCharacter,
  nameOf,
  onNavigate,
}: {
  now: number;
  showCharacter: boolean;
  nameOf: (characterId: number) => string;
  onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(DONE_PAGE);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set<string>());
  const done = useLiveQuery(async () => doneFeedEntries(await readFeed()), []);

  if (done === undefined) return null;
  if (done.length === 0) {
    return (
      <p className="px-3.5 py-8 text-center text-xs text-text-dim">{t('alerts.panel.doneEmpty')}</p>
    );
  }

  const days = doneByDay(done, now).map((day) => ({
    ...day,
    groups: groupAlertsByType(day.entries)
      .map((group) => ({
        ...group,
        entries: group.entries.toSorted((a, b) => doneAt(b) - doneAt(a)),
      }))
      .sort((a, b) => doneAt(b.entries[0]) - doneAt(a.entries[0])),
  }));
  const total = days.reduce((sum, day) => sum + day.groups.length, 0);
  const visible = days.flatMap((day, index) => {
    const before = days.slice(0, index).reduce((sum, earlier) => sum + earlier.groups.length, 0);
    const groups = day.groups.slice(0, Math.max(0, shown - before));
    return groups.length > 0 ? [{ ...day, groups }] : [];
  });

  const doneTime = (entry: NotificationFeedRecord) => (
    <time
      dateTime={new Date(doneAt(entry)).toISOString()}
      className="whitespace-nowrap tabular-nums"
    >
      {t('alerts.panel.doneAt', { time: formatTimeOfDay(new Date(doneAt(entry))) })}
    </time>
  );

  const entryLink = (entry: NotificationFeedRecord, inGroup: boolean) => {
    const name = nameOf(entry.characterId);
    const text = bodyOnOneLine(dedupeCharacterName(entry.body, name));
    return (
      <Link
        to={fireUrl(entry)}
        onClick={onNavigate}
        className={cx(
          'flex items-center gap-3 py-2 pr-3.5',
          inGroup ? 'pl-7' : 'pl-3.5',
          rowInteractiveClassName,
          focusRingInsetClassName
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{inGroup ? text : entry.title}</span>
          <span className="block text-xs text-text-dim">
            {!inGroup && (
              <>
                {showCharacter && `${name} · `}
                {text}
                {'\u00a0· '}
              </>
            )}
            {doneTime(entry)}
          </span>
        </span>
        <span aria-hidden="true" className={textActionClassName('shrink-0')}>
          {t('alerts.panel.open')}
        </span>
      </Link>
    );
  };

  const entryList = (entries: readonly NotificationFeedRecord[], label?: string) => (
    <ul aria-label={label}>
      {entries.map((entry) => (
        <li key={entry.id} className="border-b border-line">
          {entryLink(entry, true)}
        </li>
      ))}
    </ul>
  );

  const groupRow = (id: string, group: AlertTypeGroup) => {
    const expanded = open.has(id);
    const split = firesByCharacter(group.entries);
    return (
      <>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setOpen(toggled(open, id))}
          className={cx(
            'block w-full border-b border-line px-3.5 py-2 text-left',
            rowInteractiveClassName,
            focusRingInsetClassName
          )}
        >
          <span className="flex items-baseline gap-1.5 font-semibold">
            <Caret expanded={expanded} />
            <span className="min-w-0 truncate">{alertGroupLabel(t, group.target)}</span>
            <span className="shrink-0 font-normal text-text-dim">
              {' · '}
              {group.count}
            </span>
          </span>
          <span className="block text-xs text-text-dim">
            {showCharacter && `${groupCharacterLine(t, group, nameOf)}\u00a0· `}
            {doneTime(group.entries[0])}
          </span>
        </button>
        {expanded &&
          (split.length > 1
            ? split.map((part) => (
                <div key={part.characterId}>
                  <CharacterBand name={nameOf(part.characterId)} count={part.entries.length} />
                  {entryList(part.entries, nameOf(part.characterId))}
                </div>
              ))
            : entryList(group.entries))}
      </>
    );
  };

  return (
    <>
      {visible.map((day) => (
        <section key={day.at}>
          <Eyebrow as="h3" className="border-b border-line bg-panel-2 px-3.5 py-1.5">
            {day.day === 'earlier'
              ? formatDateOnly(new Date(day.at))
              : t(`alerts.panel.day.${day.day}`)}
          </Eyebrow>
          <ul>
            {day.groups.map((group) => (
              <li key={group.key}>
                {group.count > 1 ? (
                  groupRow(`${day.at}:${group.key}`, group)
                ) : (
                  <div className="border-b border-line">{entryLink(group.entries[0], false)}</div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {shown < total && (
        <div className="px-3.5 py-2">
          <Button
            size="sm"
            variant="ghost"
            className="w-full"
            onClick={() => setShown(shown + DONE_PAGE)}
          >
            {t('alerts.panel.showMore', { count: Math.min(DONE_PAGE, total - shown) })}
          </Button>
        </div>
      )}
      <p className="px-3.5 pt-2 text-xs text-text-dim">{t('alerts.panel.doneNote')}</p>
    </>
  );
}
