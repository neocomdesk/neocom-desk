import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Eyebrow, textActionClassName } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { formatDateOnly, formatTimeOfDay } from '@/lib/timestamp';
import { fireUrl } from './fires';
import { doneByDay } from './alertSections';
import { readFeed } from './feed';
import { doneFeedEntries } from './feedSelection';
import { dedupeCharacterName } from './notificationBody';

const DONE_PAGE = 10;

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
  const done = useLiveQuery(async () => doneFeedEntries(await readFeed()), []);

  if (done === undefined) return null;
  if (done.length === 0) {
    return (
      <p className="px-3.5 py-8 text-center text-xs text-text-dim">{t('alerts.panel.doneEmpty')}</p>
    );
  }

  return (
    <>
      {doneByDay(done.slice(0, shown), now).map((group) => (
        <section key={group.at}>
          <Eyebrow as="h3" className="border-b border-line bg-panel-2 px-3.5 py-1.5">
            {group.day === 'earlier'
              ? formatDateOnly(new Date(group.at))
              : t(`alerts.panel.day.${group.day}`)}
          </Eyebrow>
          <ul>
            {group.entries.map((entry) => {
              const name = nameOf(entry.characterId);
              const at = entry.dismissedAt ?? entry.firedAt;
              return (
                <li key={entry.id} className="border-b border-line">
                  <Link
                    to={fireUrl(entry)}
                    onClick={onNavigate}
                    className={cx(
                      'flex items-center gap-3 px-3.5 py-2',
                      rowInteractiveClassName,
                      focusRingInsetClassName
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{entry.title}</span>
                      <span className="block text-xs text-text-dim">
                        {showCharacter && `${name} · `}
                        {dedupeCharacterName(entry.body, name)}
                        {'\u00a0· '}
                        <time
                          dateTime={new Date(at).toISOString()}
                          className="whitespace-nowrap tabular-nums"
                        >
                          {t('alerts.panel.doneAt', { time: formatTimeOfDay(new Date(at)) })}
                        </time>
                      </span>
                    </span>
                    <span aria-hidden="true" className={textActionClassName('shrink-0')}>
                      {t('alerts.panel.open')}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {shown < done.length && (
        <div className="px-3.5 py-2">
          <Button
            size="sm"
            variant="ghost"
            className="w-full"
            onClick={() => setShown(shown + DONE_PAGE)}
          >
            {t('alerts.panel.showMore', { count: Math.min(DONE_PAGE, done.length - shown) })}
          </Button>
        </div>
      )}
      <p className="px-3.5 pt-2 text-xs text-text-dim">{t('alerts.panel.doneNote')}</p>
    </>
  );
}
