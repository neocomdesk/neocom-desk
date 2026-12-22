import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, MultiSelect, type MultiSelectGroup } from '@/components/ui';
import {
  ownedScopeLabel,
  systemLabel,
  toggleIds,
  type OwnedSystem,
  type SystemPick,
} from './ownedScope';

interface Props {
  systems: readonly OwnedSystem[];
  selection: SystemPick;
  onChange: (next: 'all' | number[]) => void;
  disabled?: boolean;
}

export function OwnedSystemPicker({ systems, selection, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const groups = useMemo<MultiSelectGroup<number>[]>(() => {
    const byRegion = new Map<string, MultiSelectGroup<number>['options'][number][]>();
    for (const system of systems) {
      const region = system.regionName ?? '';
      const label = systemLabel(system.id, systems, t);
      byRegion.set(region, [...(byRegion.get(region) ?? []), { id: system.id, label }]);
    }
    return [...byRegion]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, options]) => ({
        label,
        options: options.sort((a, b) => a.label.localeCompare(b.label)),
      }));
  }, [systems, t]);
  const available = useMemo(() => systems.map((system) => system.id), [systems]);
  const selected = useMemo<ReadonlySet<number>>(
    () => (selection === 'all' ? new Set(available) : selection),
    [selection, available]
  );
  const toggle = (ids: readonly number[]) => onChange(toggleIds(available, selection, ids));
  const scope = ownedScopeLabel(selection, systems, t);
  const ticked = available.filter((id) => selected.has(id)).length;
  const summary =
    available.length === 0 || ticked === 1
      ? scope
      : selection === 'all'
        ? t('common.checkboxSelect.all')
        : selection.size === 0
          ? t('common.checkboxSelect.none')
          : `${ticked} / ${available.length}`;

  return (
    <MultiSelect<number>
      size="sm"
      disabled={disabled}
      label={t('market.appraisal.ownedSystems.label')}
      triggerLabel={t('market.appraisal.ownedSystems.short')}
      summary={summary}
      triggerAriaLabel={t('common.checkboxSelect.labelled', {
        label: t('market.appraisal.ownedSystems.label'),
        value: scope,
      })}
      groups={groups}
      selected={selected}
      onToggle={(id) => toggle([id])}
      groupState={(group) => {
        const ticked = group.options.filter((option) => selected.has(option.id)).length;
        return ticked === 0 ? false : ticked === group.options.length || 'mixed';
      }}
      onToggleGroup={(group) => toggle(group.options.map((option) => option.id))}
      searchPlaceholder={t('market.appraisal.ownedSystems.search')}
      noResultsLabel={t(
        systems.length > 0
          ? 'market.appraisal.ownedSystems.noResults'
          : 'market.appraisal.ownedSystems.noAssets'
      )}
      extraContent={
        <div className="flex gap-2 border-b border-line p-1">
          <Button size="sm" onClick={() => onChange('all')}>
            {t('market.appraisal.ownedSystems.selectAll')}
          </Button>
          <Button size="sm" onClick={() => onChange([])}>
            {t('market.appraisal.ownedSystems.selectNone')}
          </Button>
        </div>
      }
    />
  );
}
