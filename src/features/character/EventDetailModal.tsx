import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  EmptyState,
  Modal,
  NeedsConnection,
  CachedNotice,
  Spinner,
  type ButtonVariant,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { InlineError } from '@/components/ui/InlineError';
import { KIND_TEXT } from '@/components/ui/kindTone';
import {
  loadCalendarEvent,
  respondToCalendarEvent,
  type RsvpResult,
} from '@/features/character/calendar';
import { CalendarEventFleetOp } from '@/features/fleets/CalendarEventFleetOp';
import { AddToCalendarMenu } from './AddToCalendarMenu';
import { CalendarEventFacts } from './CalendarEventFacts';
import { GrantBanner, GrantNote } from '@/app/GrantNote';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';

import { formatCountdown } from '@/lib/duration';
import { cx } from '@/lib/cx';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import type { CachedResult } from '@/esi/cache';
import type { EsiEndpointId } from '@/esi/registry';
import type {
  CalendarEventDetail,
  CalendarEventSummary,
  CalendarRsvpResponse,
} from '@/esi/endpoints';

const RSVP_ENDPOINTS = ['putCharacterCalendarResponse'] as const satisfies readonly EsiEndpointId[];

const RSVP_OPTIONS: {
  response: CalendarRsvpResponse;
  labelKey: string;
  icon: typeof Icon.Done;
  pressedVariant: ButtonVariant;
}[] = [
  {
    response: 'accepted',
    labelKey: 'calendar.rsvpAccept',
    icon: Icon.Done,
    pressedVariant: 'success',
  },
  {
    response: 'tentative',
    labelKey: 'calendar.rsvpTentative',
    icon: Icon.Tentative,
    pressedVariant: 'warning',
  },
  {
    response: 'declined',
    labelKey: 'calendar.rsvpDecline',
    icon: Icon.Blocked,
    pressedVariant: 'danger',
  },
];

const RSVP_FAILURE_KEY: Record<Exclude<RsvpResult, 'saved'>, string> = {
  offline: 'calendar.rsvpOffline',
  unconfirmed: 'calendar.rsvpUnconfirmed',
  failed: 'calendar.rsvpFailed',
};

type DetailState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'needs-reauth' }
  | { status: 'ready'; detail: CachedResult<CalendarEventDetail> };

export interface EventDetailModalProps {
  characterId: number;
  ownerName?: string;
  event: CalendarEventSummary;
  onClose: () => void;
  onResponded?: (eventId: number, response: CalendarRsvpResponse) => void;
}

export function EventDetailModal({
  characterId,
  ownerName,
  event,
  onClose,
  onResponded,
}: EventDetailModalProps) {
  const { t } = useTranslation();
  const now = useNow();
  const lacksRsvpGrant = useCharacterLacksEndpoints(characterId, RSVP_ENDPOINTS);
  const cannotRespond = ownerName !== undefined && lacksRsvpGrant;
  const load = useAsyncLoad(
    useCallback(() => loadCalendarEvent(characterId, event.event_id), [characterId, event.event_id])
  );
  const [savedResponse, setSavedResponse] = useState<{
    eventId: number;
    response: CalendarRsvpResponse;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [rsvpFailed, setRsvpFailed] = useState<Exclude<RsvpResult, 'saved'> | null>(null);

  async function respond(response: CalendarRsvpResponse) {
    setSaving(true);
    setRsvpFailed(null);
    try {
      const outcome = await respondToCalendarEvent(characterId, event.event_id, response);
      if (outcome !== 'saved') {
        setRsvpFailed(outcome);
        return;
      }
      setSavedResponse({ eventId: event.event_id, response });
      onResponded?.(event.event_id, response);
    } finally {
      setSaving(false);
    }
  }

  let state: DetailState;
  if (load.status === 'failed') state = { status: 'failed' };
  else if (load.status !== 'ready') state = { status: 'loading' };
  else if (load.data.cached) {
    const { cached } = load.data;
    state = {
      status: 'ready',
      detail:
        savedResponse?.eventId === event.event_id
          ? { ...cached, data: { ...cached.data, response: savedResponse.response } }
          : cached,
    };
  } else state = { status: load.data.needsReauth ? 'needs-reauth' : 'failed' };

  const detail = state.status === 'ready' ? state.detail.data : null;
  const startsAt = Date.parse(event.event_date);

  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-1.5">
          <Icon.CalendarEvent
            className={`size-4 shrink-0 ${KIND_TEXT.calendarEvent}`}
            aria-hidden="true"
          />
          {t('calendar.eventTitle')}
        </span>
      }
      footer={
        detail && (
          <div className="space-y-2 pb-1">
            <p id="rsvp-response-label" className={eyebrowClassName}>
              {ownerName === undefined
                ? t('calendar.yourResponse')
                : t('calendar.answeringAs', { name: ownerName })}
            </p>
            <div
              role="group"
              aria-labelledby="rsvp-response-label"
              className="grid grid-cols-3 gap-2"
            >
              {RSVP_OPTIONS.map(({ response, labelKey, icon: OptionIcon, pressedVariant }) => {
                const active = detail.response === response;
                return (
                  <NeedsConnection key={response}>
                    <Button
                      size="md"
                      wrap
                      variant={active ? pressedVariant : 'ghost'}
                      aria-pressed={active}
                      aria-disabled={saving || cannotRespond}
                      className="max-sm:flex-wrap max-sm:px-1"
                      onClick={() => void respond(response)}
                    >
                      <OptionIcon
                        size={Icon.ICON_SIZE.sm}
                        className={cx('shrink-0', !active && 'max-sm:hidden')}
                        aria-hidden="true"
                      />
                      {t(labelKey)}
                    </Button>
                  </NeedsConnection>
                );
              })}
            </div>
            <GrantNote
              characterId={characterId}
              characterName={ownerName}
              endpoints={RSVP_ENDPOINTS}
              title={ownerName === undefined ? t('calendar.rsvpGrantTitle') : undefined}
            />
            {rsvpFailed !== null && <InlineError>{t(RSVP_FAILURE_KEY[rsvpFailed])}</InlineError>}
          </div>
        )
      }
    >
      <div className="space-y-3 text-xs">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-base font-semibold break-words text-text">{event.title}</h3>
          <p
            className={`shrink-0 pt-0.5 text-sm font-semibold tabular-nums ${KIND_TEXT.calendarEvent}`}
          >
            {startsAt <= now
              ? t('calendar.started')
              : t('calendar.due', { duration: formatCountdown((startsAt - now) / 1000) })}
          </p>
        </div>
        {state.status === 'loading' ? (
          <Spinner block="panel" label={t('common.loading')} />
        ) : state.status === 'needs-reauth' ? (
          <GrantBanner characterId={characterId} endpoints={['getCharacterCalendarEvent']} />
        ) : state.status === 'failed' ? (
          <EmptyState
            title={t('common.loadFailedTitle')}
            hint={t('calendar.detailLoadFailedHint')}
            action={
              <Button size="sm" onClick={load.retry}>
                {t('common.retry')}
              </Button>
            }
            className="py-8"
          />
        ) : (
          detail && (
            <>
              {state.detail.fromCache && <CachedNotice fetchedAt={state.detail.fetchedAt} />}
              <CalendarEventFacts event={detail} />
              <div className="flex flex-wrap gap-2">
                <AddToCalendarMenu event={detail} />
                <CalendarEventFleetOp
                  eventId={event.event_id}
                  title={detail.title}
                  startsAt={Date.parse(detail.date)}
                  onLeave={onClose}
                />
              </div>
            </>
          )
        )}
      </div>
    </Modal>
  );
}
