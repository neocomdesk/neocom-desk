import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, IconButton, Panel } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { useNotificationPreferences } from '@/features/notifications/preferencesStore';
import { useNotificationAsk } from '@/features/notifications/useNotificationAsk';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { reportUsage } from '@/lib/reportUsage';
import { webPushSupport } from '@/sync/webPushSupport';
import { extractorAlertOn } from './extractorAlertModel';

let shownReported = false;

export function ExtractorAlertOffer({ characterIds }: { characterIds: readonly number[] }) {
  const { t } = useTranslation();
  const prefs = useNotificationPreferences((state) => state.value);
  const prefsHydrated = useHydratedStore(useNotificationPreferences);
  const wanted = prefsHydrated && extractorAlertOn(prefs, characterIds);
  const { visible, permission, installRequired, dismiss, enable } = useNotificationAsk(wanted);
  const [asked, setAsked] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);

  const confirmed = asked && permission === 'granted';
  const offering = !asked || permission === 'default';
  const offered = visible && offering && (installRequired || webPushSupport() === 'supported');

  useEffect(() => {
    if (!offered || shownReported) return;
    shownReported = true;
    reportUsage('extractor_alert_offer', { step: 'shown' });
  }, [offered]);

  useEffect(() => {
    if (confirmed) linkRef.current?.focus({ preventScroll: true });
  }, [confirmed]);

  if (!offered && !confirmed) return null;

  const accept = () => {
    setAsked(true);
    void enable(() => reportUsage('extractor_alert_offer', { step: 'accepted' }));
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
            ? t('notifications.extractorOffer.confirmed')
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
