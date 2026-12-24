import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { SETTINGS_TABS } from '@/app/pageTabs';
import { SlideOver } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { tabPath } from '@/lib/pageTabs';

const SECTIONS = {
  chosen: ['alerts', 'communities', 'fleetOps', 'shareLinks', 'srp', 'vetting'],
  corp: ['taxBook', 'losses', 'characters'],
} as const;

export function SyncExceptionsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <SlideOver open={open} onClose={onClose} title={t('settings.sync.exceptions.title')}>
      <div className="space-y-5 text-sm">
        {(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).map((section) => (
          <section key={section} className="space-y-2">
            <h3 className="font-semibold text-text">
              {t(`settings.sync.exceptions.${section}.title`)}
            </h3>
            <dl className="space-y-2">
              {SECTIONS[section].map((item) => (
                <div key={item}>
                  <dt className="text-text">
                    {t(`settings.sync.exceptions.${section}.${item}.name`)}
                  </dt>
                  <dd className="text-xs text-text-dim">
                    {t(`settings.sync.exceptions.${section}.${item}.what`)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section className="space-y-2">
          <h3 className="font-semibold text-text">{t('settings.sync.exceptions.spareTitle')}</h3>
          <p className="text-xs text-text-dim">
            <Trans
              i18nKey="settings.sync.exceptions.spare"
              components={{
                backup: (
                  <Link
                    to={tabPath(SETTINGS_TABS, 'app')}
                    onClick={onClose}
                    className={inlineLinkClassName}
                  />
                ),
              }}
            />
          </p>
        </section>
      </div>
    </SlideOver>
  );
}
