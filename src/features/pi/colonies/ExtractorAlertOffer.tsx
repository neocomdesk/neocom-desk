import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, IconButton, Panel } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { usePushFailure } from '@/features/notifications/pushFailure';
import { useNotificationPreferences } from '@/features/notifications/preferencesStore';
import { useNotificationAsk } from '@/features/notifications/useNotificationAsk';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { reportUsage } from '@/lib/reportUsage';
import { webPushSupport } from '@/sync/webPushSupport';
import { extractorAlertOn } from './extractorAlertModel';

let shownReported = false;

export function ExtractorAlertOffer({
  characterIds,
  ready,
}: {
  characterIds: readonly number[];
  ready: boolean;
}) {
  const { t } = useTranslation();
  const prefs = useNotificationPreferences((state) => state.value);
  const prefsHydrated = useHydratedStore(useNotificationPreferences);
  const wanted = ready && prefsHydrated && extractorAlertOn(prefs, characterIds);
  const { visible, permission, installRequired, dismiss, enable } = useNotificationAsk(wanted);
  const [granted, setGranted] = useState(false);
  const pushFailed = usePushFailure((state) => state.value !== null);
  useHydratedStore(usePushFailure);
  const linkRef = useRef<HTMLAnchorElement>(null);

  const confirmed = granted && permission === 'granted';
  const offered = visible && (installRequired || webPushSupport() === 'supported');
  const askable = offered && !installRequired;

  useEffect(() => {
    if (!askable || shownReported) return;
    shownReported = true;
    reportUsage('extractor_alert_offer', { step: 'shown' });
  }, [askable]);

  useEffect(() => {
    if (confirmed) linkRef.current?.focus({ preventScroll: true });
  }, [confirmed]);

  if (!offered && !confirmed) return null;

  const accept = () => {
    void enable(() => {
      setGranted(true);
      reportUsage('extractor_alert_offer', { step: 'accepted' });
    });
  };
  const decline = () => {
    reportUsage('extractor_alert_offer', { step: 'dismissed' });
    dismiss();
  };

  return (
    <Panel padded={false}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-xs text-text-dim">
        <p role="status" className="min-w-0 flex-1 basis-64">
          {confirmed
            ? t(
                pushFailed
                  ? 'settings.notifications.reach.failed'
                  : 'notifications.extractorOffer.confirmed'
              )
            : t(
                installRequired
                  ? 'notifications.prompt.installRequiredBody'
                  : 'notifications.extractorOffer.body'
              )}
        </p>
        {confirmed ? (
          <Link ref={linkRef} to="/settings/notifications" className={inlineLinkClassName}>
            {t('notifications.extractorOffer.settingsLink')}
          </Link>
        ) : (
          <div className="ml-auto flex items-center gap-2">
            {!installRequired && (
              <Button size="sm" onClick={accept}>
                {t('notifications.extractorOffer.enable')}
              </Button>
            )}
            <IconButton
              size="sm"
              icon={<Icon.Close />}
              label={t('notifications.extractorOffer.dismiss')}
              onClick={decline}
            />
          </div>
        )}
      </div>
    </Panel>
  );
}
