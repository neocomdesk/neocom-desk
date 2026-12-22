import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';

export function MadeMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid="pi-map-made"
      className={cx('shrink-0 text-success', className)}
    >
      <Icon.Done size={Icon.ICON_SIZE.sm} aria-hidden="true" />
    </span>
  );
}
