import {
  DRONE_CATEGORY_ID,
  FIGHTER_CATEGORY_ID,
  MODULE_CATEGORY_ID,
  SHIP_CATEGORY_ID,
  SUBSYSTEM_CATEGORY_ID,
} from '@/sde/categories';
import { loadGroupCategories, loadGroupNamesFile, loadTypes } from '@/sde/loadSde';
import type { PickerItem } from './pickerChoices';

const MODULE_LIKE = new Set([
  MODULE_CATEGORY_ID,
  DRONE_CATEGORY_ID,
  SUBSYSTEM_CATEGORY_ID,
  FIGHTER_CATEGORY_ID,
]);

export async function loadPickerItems(): Promise<{
  items: PickerItem[];
  typeName: (typeId: number) => string | undefined;
}> {
  const [types, categories, groups] = await Promise.all([
    loadTypes(),
    loadGroupCategories(),
    loadGroupNamesFile(),
  ]);
  const items = Object.entries(types).flatMap(([id, type]): PickerItem[] => {
    const category = categories[String(type.groupID)];
    const kind =
      category === SHIP_CATEGORY_ID ? 'ship' : MODULE_LIKE.has(category) ? 'module' : null;
    return kind
      ? [{ typeId: Number(id), name: type.name, group: groups[String(type.groupID)] ?? '', kind }]
      : [];
  });
  return { items, typeName: (typeId) => types[String(typeId)]?.name };
}
