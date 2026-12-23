import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';

export const productRowClassName = cx(
  'flex min-h-9 w-full items-center gap-2 rounded-xs px-1 text-left text-sm touch:min-h-11',
  rowInteractiveClassName,
  focusRingInsetClassName
);
