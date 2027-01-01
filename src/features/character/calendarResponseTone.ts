import type { CalendarEventSummary, CalendarRsvpResponse } from '@/esi/endpoints';
import * as Icon from '@/components/ui/icons';

export const RESPONSE_KEY: Record<CalendarEventSummary['event_response'], string> = {
  accepted: 'calendar.responseAccepted',
  declined: 'calendar.responseDeclined',
  tentative: 'calendar.responseTentative',
  not_responded: 'calendar.responseNotResponded',
};

export const RESPONSE_TEXT_TONE: Record<CalendarEventSummary['event_response'], string> = {
  accepted: 'text-success',
  declined: 'text-danger',
  tentative: 'text-warning',
  not_responded: 'text-text-dim',
};

export const RESPONSE_ICON = {
  accepted: Icon.Done,
  declined: Icon.Blocked,
  tentative: Icon.Tentative,
} as const satisfies Record<CalendarRsvpResponse, typeof Icon.Done>;
