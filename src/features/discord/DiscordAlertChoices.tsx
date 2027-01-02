import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { eventEntry } from '@/features/notifications/eventEntries';
import { eventLabelKey, type NotificationEventId } from '@/features/notifications/events';
import { notificationTopics, type TopicId } from '@/features/notifications/topics';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';

export function DiscordAlertChoices({
  available,
  events,
  onToggle,
}: {
  available: readonly NotificationEventId[];
  events: ReadonlySet<NotificationEventId>;
  onToggle: (eventId: NotificationEventId) => void;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const [openTopics, setOpenTopics] = useState<ReadonlySet<TopicId>>(new Set());
  const topics = notificationTopics(available);
  const scheduled = [...events].some((id) => eventEntry(id).projection !== null);

  const boxes = (ids: readonly NotificationEventId[]) =>
    ids.map((eventId) => (
      <label
        key={eventId}
        className={cx('flex items-center gap-2 py-0.5 text-xs', tappableRowClassName)}
      >
        <Checkbox checked={events.has(eventId)} onChange={() => onToggle(eventId)} />
        {t(eventLabelKey(eventId))}
      </label>
    ));

  return (
    <>
      {phone ? (
        <div>
          {topics.map((topic) => (
            <Disclosure
              key={topic.id}
              label={t(`settings.notifications.group.${topic.id}`)}
              trailing={`${topic.eventIds.filter((id) => events.has(id)).length}/${topic.eventIds.length}`}
              expanded={openTopics.has(topic.id)}
              onToggle={() => setOpenTopics((held) => toggled(held, topic.id))}
            >
              {boxes(topic.eventIds)}
            </Disclosure>
          ))}
        </div>
      ) : (
        <div className="columns-2 gap-6 lg:columns-3">
          {topics.map((topic) => (
            <fieldset key={topic.id} className="mb-3 break-inside-avoid">
              <legend className={cx(eyebrowClassName, 'pb-1')}>
                {t(`settings.notifications.group.${topic.id}`)}
              </legend>
              {boxes(topic.eventIds)}
            </fieldset>
          ))}
        </div>
      )}
      <div className="text-xs text-text-dim">
        {scheduled && <p>{t('discord.alerts.hintScheduled')}</p>}
        {events.has('priceZoneEntered') && <p>{t('discord.alerts.hintZone')}</p>}
      </div>
    </>
  );
}

function toggled(held: ReadonlySet<TopicId>, id: TopicId): ReadonlySet<TopicId> {
  const next = new Set(held);
  if (!next.delete(id)) next.add(id);
  return next;
}
