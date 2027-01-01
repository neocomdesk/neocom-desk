import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, LiveStatus, Panel } from '@/components/ui';
import { useApplyUpdate, useUpdateStatusLine } from './useUpdateState';
import { ActionResult } from '@/features/settings/settingsFields';

export function UpdatePanel() {
  const { t } = useTranslation();
  const { status, line } = useUpdateStatusLine();
  const { updating, notice, update } = useApplyUpdate();
  const available = status === 'available';

  return (
    <Panel title={t('settings.updateTitle')}>
      <LiveStatus>{line}</LiveStatus>
      <Fields variant="form">
        <Field label={t('settings.updateStatusLabel')}>
          <p className={available ? 'text-accent' : 'text-text-dim'}>{line}</p>
          <Button
            size="sm"
            variant={available ? 'accent' : 'ghost'}
            loading={updating}
            onClick={update}
          >
            {t(available ? 'settings.updateAction' : 'settings.updateCheckAction')}
          </Button>
          {notice && <ActionResult kind={notice.kind}>{notice.text}</ActionResult>}
        </Field>
      </Fields>
    </Panel>
  );
}
