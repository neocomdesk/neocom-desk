import { useTranslation } from 'react-i18next';
import {
  Checkbox,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { DIGEST_EVENT_IDS, nextDigestSlot, type DigestEventId } from '@/engine/dailyDigest';
import { cx } from '@/lib/cx';
import { formatCalendarTimestamp, formatTimeOfDay } from '@/lib/timestamp';
import { useNow } from '@/lib/useNow';
import { setDeviceNotificationPrefs } from './preferences';
import { useNotificationPreferences } from './preferencesStore';
import { dailyDigestView, withDailyDigest, type DailyDigestPrefs } from './dailyDigestPrefs';
import { quietHoursPayload } from './quietTime';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export function DailyDigestFields() {
  const { t } = useTranslation();
  const prefs = useNotificationPreferences((state) => state.value);
  const now = useNow();
  const summary = dailyDigestView(prefs);
  const save = (patch: Partial<DailyDigestPrefs>) =>
    void setDeviceNotificationPrefs(withDailyDigest(prefs, patch));
  const toggleEvent = (event: DigestEventId) =>
    save({
      events: DIGEST_EVENT_IDS.filter((id) => (id === event) !== summary.events.includes(id)),
    });
  const rowClassName = cx('flex items-center gap-2 text-xs text-text', tappableRowClassName);
  const next = nextDigestSlot(now, summary.hour, quietHoursPayload(prefs));

  return (
    <div className="space-y-1 pt-1 sm:pl-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text">
        <span aria-hidden="true">{t('settings.notifications.dailyDigest.sendAt')}</span>
        <Select value={String(summary.hour)} onValueChange={(hour) => save({ hour: Number(hour) })}>
          <SelectTrigger size="sm" aria-label={t('settings.notifications.dailyDigest.sendAt')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {HOURS.map((hour) => (
              <SelectItem key={hour} value={String(hour)}>
                {formatTimeOfDay(new Date(2000, 0, 1, hour))}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-text-dim">{t('settings.notifications.dailyDigest.localTime')}</span>
      </div>
      {DIGEST_EVENT_IDS.map((event) => (
        <label key={event} className={rowClassName}>
          <Checkbox checked={summary.events.includes(event)} onChange={() => toggleEvent(event)} />
          {t(`settings.notifications.dailyDigest.events.${event}`)}
        </label>
      ))}
      <p className="text-[0.6875rem] text-text-dim">
        <span className="block">
          {t('settings.notifications.dailyDigest.next', {
            time: formatCalendarTimestamp(new Date(next)),
          })}
        </span>
        <span className="block">{t('settings.notifications.dailyDigest.warnings')}</span>
        <span className="block">{t('settings.notifications.dailyDigest.scope')}</span>
      </p>
    </div>
  );
}
