import { useTranslation } from 'react-i18next';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui';
import { ExternalMark } from '@/components/ui/ExternalLink';
import * as Icon from '@/components/ui/icons';
import type { CalendarEventDetail } from '@/esi/endpoints';
import { stripEveMarkup } from '@/features/skills/typeDisplay';
import { buildIcsFile, googleCalendarUrl, type CalendarExportEvent } from '@/lib/calendarExport';
import { downloadTextFile } from '@/lib/download';

function exportEventOf(detail: CalendarEventDetail): CalendarExportEvent {
  return {
    eventId: detail.event_id,
    title: detail.title,
    start: new Date(detail.date),
    durationMinutes: detail.duration,
    description: detail.text ? stripEveMarkup(detail.text) : undefined,
  };
}

export function AddToCalendarMenu({ event }: { event: CalendarEventDetail }) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm">
          <Icon.CalendarEvent size={Icon.ICON_SIZE.sm} aria-hidden="true" />
          {t('calendar.addToCalendar')}
          <Icon.Expanded size={Icon.ICON_SIZE.sm} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem
          onSelect={() =>
            window.open(googleCalendarUrl(exportEventOf(event)), '_blank', 'noopener')
          }
        >
          {t('calendar.googleCalendar')}
          <ExternalMark />
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            downloadTextFile(
              `${event.event_id}.ics`,
              buildIcsFile(exportEventOf(event)),
              'text/calendar;charset=utf-8'
            )
          }
        >
          {t('calendar.downloadIcs')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
