import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';

export function MadeMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid="pi-map-made"
      className={cx(
        'grid size-[0.875rem] place-items-center rounded-xs bg-success p-px text-bg',
        className
      )}
    >
      <Icon.Done size="100%" aria-hidden="true" />
    </span>
  );
}
