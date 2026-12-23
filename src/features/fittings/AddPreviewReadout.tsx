import { useTranslation } from 'react-i18next';
import { StatChange } from '@/components/ui';
import type { AddPreview } from './useModuleAddPreview';
import { fixed1 } from '@/lib/fixedFormat';

const MAX_LISTED = 6;

interface AddPreviewReadoutProps {
  preview: AddPreview | null;
  name: string;
}

const BOX_CLASS =
  'sticky bottom-0 z-10 h-44 overflow-y-auto rounded-xs border border-line bg-panel-2 px-2 py-1.5 text-xs';

export function AddPreviewReadout({ preview, name }: AddPreviewReadoutProps) {
  const { t } = useTranslation();
  if (!preview) {
    return (
      <div role="status" className={`${BOX_CLASS} text-text-dim`}>
        {t('fittings.add.preview.hint')}
      </div>
    );
  }
  const { delta, fits, overage, canFly } = preview;
  const listed = delta.changes.slice(0, MAX_LISTED);
  const hidden = delta.count - listed.length;
  return (
    <div role="status" className={`${BOX_CLASS} space-y-1`}>
      <p className="font-semibold">{t('fittings.add.preview.title', { name })}</p>
      {listed.length === 0 ? (
        <p className="text-text-dim">{t('fittings.variations.noChanges')}</p>
      ) : (
        <ul className="space-y-0.5">
          {listed.map((change) => (
            <li key={change.key}>
              <StatChange change={change} />
            </li>
          ))}
          {hidden > 0 && (
            <li className="text-text-dim">{t('fittings.add.preview.more', { count: hidden })}</li>
          )}
        </ul>
      )}
      <p className={fits && canFly ? 'text-text-dim' : 'text-warning'}>
        {[
          fits
            ? t('fittings.variations.fitsYes')
            : overage
              ? t('fittings.variations.stillOverBy', {
                  amount: fixed1(overage.amount),
                  resource: t(`fittings.list.${overage.resource}`),
                })
              : t('fittings.variations.fitsNo'),
          canFly ? t('fittings.variations.canFlyYes') : t('fittings.variations.canFlyNo'),
        ].join(' · ')}
      </p>
    </div>
  );
}
