import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { LiveNote } from '@/components/ui/LiveStatus';
import { PROJECTION_HORIZON_MS } from '@/engine/projection';
import { MINUTE_MS } from '@/lib/age';
import { POLL_INTERVAL_MS } from './pollInterval';
import { formatCalendarTimestamp } from '@/lib/timestamp';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useNotificationPreferences } from './preferencesStore';
import { useProjectionUploadedAt, useTestPushSupported } from './pushReach';
import { quietTimeView } from './quietTime';
import { OPEN_ONLY_EVENT_COUNT } from './reach';
import { sendTestPush, type TestPushOutcome } from './testPush';
import { useDevicePushState } from './useDevicePushState';

function Row({
  title,
  detail,
  status,
  warn = false,
  action,
}: {
  title: string;
  detail: ReactNode;
  status?: ReactNode;
  warn?: boolean;
  action?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs">
      <span className="min-w-0 flex-1 basis-48">
        <span className="block text-text">{title}</span>
        <span className="block text-[0.6875rem] text-text-dim">{detail}</span>
      </span>
      {status !== undefined && (
        <span className={warn ? 'text-warning' : 'text-text-dim'}>{status}</span>
      )}
      {action}
    </li>
  );
}

export function ReachRows({
  loggedIn,
  total,
  needsLogin,
  manageAction,
  quietTimeAction,
}: {
  loggedIn: number;
  total: number;
  needsLogin: number;
  manageAction?: ReactNode;
  quietTimeAction?: ReactNode;
}) {
  const { t } = useTranslation();
  const prefs = useNotificationPreferences((state) => state.value);
  const uploadedAt = useProjectionUploadedAt((state) => state.value);
  const testSupported = useTestPushSupported((state) => state.value);
  useHydratedStore(useProjectionUploadedAt);
  useHydratedStore(useTestPushSupported);
  const push = useDevicePushState();
  const [test, setTest] = useState<'idle' | 'sending' | TestPushOutcome>('idle');
  const quiet = quietTimeView(prefs);
  const key = (name: string) => `settings.notifications.reach.${name}`;

  const pushOn = push.kind === 'on';
  const on = t(key('on'));
  const off = t(key('off'));
  const closedStatus = pushOn ? on : off;
  const blocked =
    push.kind === 'off'
      ? t(`settings.notifications.channelOff.${push.reason}`)
      : push.kind === 'failed'
        ? t(key('failed'))
        : null;
  const coveredUntil =
    pushOn && uploadedAt > 0
      ? t(key('coveredUntil'), {
          time: formatCalendarTimestamp(new Date(uploadedAt + PROJECTION_HORIZON_MS)),
        })
      : null;

  async function send() {
    setTest('sending');
    setTest(await sendTestPush());
  }

  return (
    <DividedList as="ul">
      <Row
        title={t(key('openTitle'))}
        detail={t(key('openDetail'), { count: POLL_INTERVAL_MS / MINUTE_MS })}
        status={prefs.masterEnabled ? on : off}
        warn={!prefs.masterEnabled}
      />
      <Row
        title={t(key('timedTitle'))}
        detail={blocked ?? coveredUntil ?? t(key('timedDetail'))}
        status={closedStatus}
        warn={!pushOn}
      />
      <Row
        title={t(key('loginTitle'))}
        detail={
          blocked ?? t('settings.notifications.alertsWhenClosed.summary', { on: loggedIn, total })
        }
        status={
          needsLogin > 0
            ? t('settings.notifications.alertsWhenClosed.needsSignInCount', { count: needsLogin })
            : loggedIn > 0
              ? closedStatus
              : off
        }
        warn={!pushOn || needsLogin > 0 || loggedIn === 0}
        action={manageAction}
      />
      <Row
        title={t(key('serverTitle'))}
        detail={blocked ?? t(key('serverDetail'))}
        status={closedStatus}
        warn={!pushOn}
      />
      <Row
        title={t(key('openOnlyTitle'))}
        detail={t(key('openOnlyDetail'), { count: OPEN_ONLY_EVENT_COUNT })}
      />
      <Row
        title={t('settings.notifications.quietTime.label')}
        detail={
          quiet.enabled
            ? t(key(quiet.allowAttacks ? 'quietAttacks' : 'quietAll'), {
                start: quiet.start,
                end: quiet.end,
              })
            : t(key('quietOff'))
        }
        action={quietTimeAction}
      />
      {testSupported && pushOn && (
        <Row
          title={t(key('testTitle'))}
          detail={
            <LiveNote>
              {test === 'sent'
                ? t(key('testSent'))
                : test === 'failed'
                  ? t(key('testFailed'))
                  : test === 'tooSoon'
                    ? t(key('testTooSoon'))
                    : t(key('testDetail'))}
            </LiveNote>
          }
          action={
            <Button size="sm" loading={test === 'sending'} onClick={() => void send()}>
              {t(key('testSend'))}
            </Button>
          }
        />
      )}
    </DividedList>
  );
}
