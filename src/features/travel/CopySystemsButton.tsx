import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui';
import { LiveStatus } from '@/components/ui/LiveStatus';
import * as Icon from '@/components/ui/icons';
import { writeToClipboard } from '@/lib/clipboard';
import { useCopyFeedback } from '@/lib/useCopyFeedback';

const COPIED_MS = 2000;

export function CopySystemsButton({
  names,
  className,
}: {
  names: readonly string[];
  className?: string;
}) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'ok' | 'failed'>(COPIED_MS);
  if (names.length === 0) return null;
  const outcome =
    copied === 'ok'
      ? t('travel.jumpDrive.systemsCopied')
      : copied === 'failed'
        ? t('travel.jumpDrive.copyFailed')
        : null;
  return (
    <>
      <IconButton
        size="sm"
        className={className}
        icon={copied === 'ok' ? <Icon.Done /> : <Icon.CopyToClipboard />}
        label={outcome ?? t('travel.jumpDrive.copySystems')}
        onClick={() =>
          void writeToClipboard(names.join('\n')).then(
            () => flash('ok'),
            () => flash('failed')
          )
        }
      />
      <LiveStatus>{outcome}</LiveStatus>
    </>
  );
}
