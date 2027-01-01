import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field } from '@/components/ui';
import { markStoresStale } from '@/app/staleStoresReload';
import { db } from '@/db';
import { VIEW_PREFERENCE_KEYS } from '@/lib/viewPreferenceKeys';
import { ActionResult } from '@/features/settings/settingsFields';

export function ResetViewPreferences() {
  const { t } = useTranslation();
  const [confirmed, setConfirmed] = useState(false);

  async function handleReset() {
    await db.settings.bulkDelete([...VIEW_PREFERENCE_KEYS]);
    setConfirmed(true);
    setTimeout(() => setConfirmed(false), 2000);
    markStoresStale();
  }

  return (
    <Field label={t('settings.viewPrefsLabel')} note={t('settings.resetViewPrefsHint')}>
      <Button size="sm" onClick={() => void handleReset()}>
        {t('settings.resetViewPrefs')}
      </Button>
      {confirmed && (
        <ActionResult kind="success">{t('settings.resetViewPrefsConfirm')}</ActionResult>
      )}
    </Field>
  );
}
