import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { LiveNote } from '@/components/ui/LiveStatus';
import { cx } from '@/lib/cx';
import { useNow } from '@/lib/useNow';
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
      {action}
      {status !== undefined && (
        <span className={cx('min-w-8 text-right', warn ? 'text-warning' : 'text-text-dim')}>
          {status}
        </span>
      )}
    </li>
  );
}

export function ReachRows({
  loggedIn,
  total,
  needsLogin,
  manageAction,
  quietTimeAction,
  quietTime = true,
}: {
  loggedIn: number;
  total: number;
  needsLogin: number;
  manageAction?: ReactNode;
  quietTimeAction?: ReactNode;
  quietTime?: boolean;
}) {
  const { t } = useTranslation();
  const prefs = useNotificationPreferences((state) => state.value);
  const uploadedAt = useProjectionUploadedAt((state) => state.value);
  const testSupported = useTestPushSupported((state) => state.value);
  useHydratedStore(useProjectionUploadedAt);
  useHydratedStore(useTestPushSupported);
  const push = useDevicePushState();
  const now = useNow();
  const [test, setTest] = useState<'idle' | 'sending' | TestPushOutcome>('idle');
  const quiet = quietTimeView(prefs);
  const key = (name: string) => `settings.notifications.reach.${name}`;

  const pushOn = push.kind === 'on';
  const on = t(key('on'));
  const off = t(key('off'));
  const closedStatus = pushOn ? on : off;
  const blocked =
    push.kind === 'off'
      ? t(key(`blocked.${push.reason}`))
      : push.kind === 'failed'
        ? t(key('failed'))
        : null;
  const coveredEnd = uploadedAt + PROJECTION_HORIZON_MS;
  const stamped = pushOn && uploadedAt > 0;
  const lapsed = stamped && coveredEnd <= now;
  const coverage = stamped
    ? t(key(lapsed ? 'coverageEnded' : 'coveredUntil'), {
        time: formatCalendarTimestamp(new Date(coveredEnd)),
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
        detail={blocked ?? coverage ?? t(key('timedDetail'))}
        status={lapsed ? off : closedStatus}
        warn={!pushOn || lapsed}
      />
      <Row
        title={t(key('loginTitle'))}
        detail={blocked ?? t(key('loggedIn'), { on: loggedIn, total })}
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
      {quietTime && (
        <Row
          title={t('settings.notifications.quietTime.label')}
          detail={
            quiet.enabled
              ? t(key(quiet.allowAttacks ? 'quietAttacks' : 'quietAll'), {
                  start: quiet.start,
                  end: quiet.end,
                })
              : t(key('quietDetail'))
          }
          status={quiet.enabled ? on : off}
          action={quietTimeAction}
        />
      )}
      {testSupported && pushOn && (
        <Row
          title={t(key('testTitle'))}
          detail={
            <LiveNote className={test === 'failed' ? 'text-warning' : undefined}>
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
