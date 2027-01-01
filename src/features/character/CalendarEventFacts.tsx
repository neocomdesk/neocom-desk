import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { CalendarEventDetail } from '@/esi/endpoints';
import {
  AllianceLink,
  CharacterLink,
  CorporationLink,
  FactionLink,
} from '@/features/entities/EntityLink';
import { stripEveMarkup } from '@/features/skills/typeDisplay';
import { MINUTE_MS } from '@/lib/age';
import { formatDuration } from '@/lib/duration';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimeSpan } from '@/lib/timestamp';

const HOST_LINK = {
  character: CharacterLink,
  corporation: CorporationLink,
  alliance: AllianceLink,
  faction: FactionLink,
} as const;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-text-dim">{label}</dt>
      <dd className="min-w-0 break-words text-text">{children}</dd>
    </>
  );
}

function Host({ event }: { event: CalendarEventDetail }) {
  const { t } = useTranslation();
  if (event.owner_type === 'eve_server') return event.owner_name;
  const HostLink = HOST_LINK[event.owner_type];
  return (
    <>
      <HostLink id={event.owner_id}>{event.owner_name}</HostLink>
      <span className="text-text-dim"> · {t(`calendar.hostType.${event.owner_type}`)}</span>
    </>
  );
}

export function CalendarEventFacts({ event }: { event: CalendarEventDetail }) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const start = new Date(event.date);
  const end = new Date(start.getTime() + event.duration * MINUTE_MS);
  const eveTime = t('calendar.eveTime', { time: formatTimeSpan(start, end, 'UTC') });
  const text = stripEveMarkup(event.text).trim();

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
      <Fact label={t('calendar.when')}>
        {zone === 'UTC' ? eveTime : formatTimeSpan(start, end, zone)}
        {event.duration > 0 && (
          <span className="text-text-dim"> · {formatDuration(event.duration * 60)}</span>
        )}
        {zone !== 'UTC' && <span className="block text-text-dim">{eveTime}</span>}
      </Fact>
      {event.owner_name && (
        <Fact label={t('calendar.host')}>
          <Host event={event} />
        </Fact>
      )}
      {event.importance > 0 && (
        <Fact label={t('calendar.priority')}>
          <span className="text-warning">{t('calendar.important')}</span>
        </Fact>
      )}
      {text && (
        <Fact label={t('calendar.details')}>
          <span className="whitespace-pre-wrap">{text}</span>
        </Fact>
      )}
    </dl>
  );
}
