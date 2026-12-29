import { useState } from 'react';
import type { DataTableColumn, DataTablePhoneColumnGroup } from './dataTableTypes';

export function usePhoneColumnGroups<T>(
  columns: readonly DataTableColumn<T>[],
  groups: readonly DataTablePhoneColumnGroup[] | undefined,
  enabled: boolean
) {
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const active = enabled && groups !== undefined;
  const offered = active
    ? groups.filter((group) =>
        columns.some(
          (column) => !column.stickyStart && (group.columnIds?.includes(column.id) ?? true)
        )
      )
    : [];
  const selected = offered.find((group) => group.id === chosen) ?? offered[0];
  const ids = selected?.columnIds;
  return {
    active,
    columns: ids
      ? [
          ...columns.filter((column) => column.stickyStart),
          ...ids.flatMap((id) =>
            columns.filter((column) => column.id === id && !column.stickyStart)
          ),
        ]
      : columns,
    picker: {
      options: offered.map((group) => ({ value: group.id, label: group.label })),
      value: selected?.id ?? '',
      onChange: setChosen,
    },
  };
}
