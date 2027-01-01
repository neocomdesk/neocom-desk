import type { BlueprintKind } from '@/engine/blueprintKind';
import { cx } from '@/lib/cx';
import type { Translate } from '@/lib/translate';

interface BlueprintBadgeProps {
  kind: BlueprintKind;
  t: Translate;
}

const BLUEPRINT_BADGE: Record<BlueprintKind, { label: string; name: string; className: string }> = {
  original: {
    label: 'assets.blueprintBadge.original.label',
    name: 'assets.blueprintBadge.original.name',
    className: 'text-accent',
  },
  copy: {
    label: 'assets.blueprintBadge.copy.label',
    name: 'assets.blueprintBadge.copy.name',
    className: 'text-blueprint-copy',
  },
};

export function BlueprintBadge({ kind, t }: BlueprintBadgeProps) {
  const badge = BLUEPRINT_BADGE[kind];
  return (
    <span
      className={cx(
        'ml-1.5 shrink-0 rounded-xs bg-panel-2 px-1 py-0.5 text-[0.6875rem] font-semibold',
        badge.className
      )}
    >
      <span aria-hidden="true">{t(badge.label)}</span>
      <span className="sr-only">{t(badge.name)}</span>
    </span>
  );
}
