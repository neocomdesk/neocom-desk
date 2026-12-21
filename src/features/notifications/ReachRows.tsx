import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { focusRingInsetClassName, inlineLinkClassName } from '@/components/ui/controlStyles';
import { LiveNote } from '@/components/ui/LiveStatus';
import { PROJECTION_HORIZON_MS } from '@/engine/projection';
import { MINUTE_MS } from '@/lib/age';
import { cx } from '@/lib/cx';
import { formatCalendarTimestamp } from '@/lib/timestamp';
import { useNow } from '@/lib/useNow';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { POLL_INTERVAL_MS } from './pollInterval';
import { reachPathsOff, useNotificationPreferences } from './preferencesStore';
import { useProjectionUploadedAt, useTestPushSupported } from './pushReach';
import { QuietTimeFields } from './QuietTimeFields';
import { setDeviceNotificationPrefs } from './preferences';
import { quietTimeView, withQuietTime } from './quietTime';
import type { ReachPath } from './reachPaths';
import { sendTestPush, type TestPushOutcome } from './testPush';
import { useDevicePushState } from './useDevicePushState';
import { useReachToggle } from './useReachToggle';

const linkClassName = cx(inlineLinkClassName, focusRingInsetClassName, 'touch:min-h-9');

function TextLink({
  warn,
  label,
  checked,
  onClick,
  children,
}: {
  warn?: boolean;
  label?: string;
  checked?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? undefined : 'switch'}
      aria-checked={checked}
      aria-haspopup={checked === undefined ? 'dialog' : undefined}
      aria-label={label}
      onClick={onClick}
      className={cx(linkClassName, warn && 'text-warning!')}
    >
      {children}
    </button>
  );
}

function Row({
  title,
  detail,
  status,
  children,
}: {
  title: string;
  detail: ReactNode;
  status?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 flex-1">
          <span className="block text-text">{title}</span>
          <span className="block text-[0.6875rem] text-text-dim">{detail}</span>
        </span>
        {status}
      </div>
      {children}
    </li>
  );
}

export function ReachRows({
  loggedIn,
  total,
  waiting,
  onLogIn,
  onManageLogins,
}: {
  loggedIn: number;
  total: number;
  waiting: readonly number[];
  onLogIn: (characterIds: readonly number[]) => void;
  onManageLogins: () => void;
}) {
  const { t } = useTranslation();
  const prefs = useNotificationPreferences((state) => state.value);
  const uploadedAt = useProjectionUploadedAt((state) => state.value);
  const testSupported = useTestPushSupported((state) => state.value);
  useHydratedStore(useProjectionUploadedAt);
  useHydratedStore(useTestPushSupported);
  const push = useDevicePushState();
  const toggle = useReachToggle();
  const now = useNow();
  const [test, setTest] = useState<'idle' | 'sending' | TestPushOutcome>('idle');
  const quiet = quietTimeView(prefs);
  const off = reachPathsOff(prefs);
  const key = (name: string) => `settings.notifications.reach.${name}`;

  const pushOn = push.kind === 'on';
  const fixable =
    push.kind !== 'off' ||
    !['permissionDenied', 'permissionUnsupported', 'installRequired'].includes(push.reason);
  const blocked =
    push.kind === 'off'
      ? t(key(`blocked.${push.reason}`))
      : push.kind === 'failed'
        ? t(key('failed'))
        : null;
  const coveredEnd = uploadedAt + PROJECTION_HORIZON_MS;
  const stamped = pushOn && !off.has('timed') && uploadedAt > 0;
  const lapsed = stamped && coveredEnd <= now;
  const coverage = stamped
    ? t(key(lapsed ? 'coverageEnded' : 'coveredUntil'), {
        time: formatCalendarTimestamp(new Date(coveredEnd)),
      })
    : null;

  const switchFor = (path: ReachPath, title: string, available: boolean) => {
    const checked = available && !off.has(path);
    if (!checked && !fixable) return <span className="text-warning">{t(key('off'))}</span>;
    return (
      <TextLink
        label={title}
        checked={checked}
        warn={!checked}
        onClick={() => toggle(path, !checked)}
      >
        {t(key(checked ? 'on' : 'off'))}
      </TextLink>
    );
  };

  async function send() {
    setTest('sending');
    setTest(await sendTestPush());
  }

  const openTitle = t(key('openTitle'));
  const timedTitle = t(key('timedTitle'));
  const loginTitle = t(key('loginTitle'));
  const serverTitle = t(key('serverTitle'));
  const quietLabel = t('settings.notifications.quietTime.label');
  const loginOff = off.has('login');

  return (
    <DividedList as="ul">
      <Row
        title={openTitle}
        detail={
          push.kind === 'off'
            ? blocked
            : t(key('openDetail'), { count: POLL_INTERVAL_MS / MINUTE_MS })
        }
        status={switchFor('open', openTitle, push.kind !== 'off')}
      />
      <Row
        title={timedTitle}
        detail={blocked ?? coverage ?? t(key('timedDetail'))}
        status={switchFor('timed', timedTitle, pushOn && !lapsed)}
      />
      <Row
        title={loginTitle}
        detail={
          <>
            {blocked !== null && <span className="block">{blocked}</span>}
            <TextLink onClick={onManageLogins}>
              {t(key('loggedIn'), { on: loggedIn, total })}
            </TextLink>
          </>
        }
        status={
          <>
            {!loginOff && waiting.length > 0 && (
              <TextLink warn onClick={() => onLogIn(waiting)}>
                {t('settings.notifications.alertsWhenClosed.needsSignInCount', {
                  count: waiting.length,
                })}
              </TextLink>
            )}
            {(loggedIn > 0 || waiting.length === 0 || loginOff) &&
              switchFor('login', loginTitle, pushOn && loggedIn > 0)}
          </>
        }
      />
      <Row
        title={serverTitle}
        detail={blocked ?? t(key('serverDetail'))}
        status={switchFor('server', serverTitle, pushOn)}
      />
      <Row
        title={quietLabel}
        detail={
          quiet.enabled
            ? t(key(quiet.allowAttacks ? 'quietAttacks' : 'quietAll'), {
                start: quiet.start,
                end: quiet.end,
              })
            : t('settings.notifications.quietTime.hint')
        }
        status={
          <TextLink
            label={quietLabel}
            checked={quiet.enabled}
            onClick={() =>
              void setDeviceNotificationPrefs(withQuietTime(prefs, { enabled: !quiet.enabled }))
            }
          >
            {t(key(quiet.enabled ? 'on' : 'off'))}
          </TextLink>
        }
      >
        {quiet.enabled && <QuietTimeFields />}
      </Row>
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
          status={
            <Button size="sm" loading={test === 'sending'} onClick={() => void send()}>
              {t(key('testSend'))}
            </Button>
          }
        />
      )}
    </DividedList>
  );
}
