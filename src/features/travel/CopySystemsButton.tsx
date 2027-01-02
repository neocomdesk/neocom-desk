import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui';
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
  const { copied, flash } = useCopyFeedback(COPIED_MS);
  if (names.length === 0) return null;
  return (
    <IconButton
      size="sm"
      className={className}
      icon={copied ? <Icon.Done /> : <Icon.CopyToClipboard />}
      label={copied ? t('travel.jumpDrive.systemsCopied') : t('travel.jumpDrive.copySystems')}
      onClick={() => void writeToClipboard(names.join('\n')).then(() => flash())}
    />
  );
}
