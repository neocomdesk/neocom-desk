import type { SmartSection } from './data/types';
import type { WidgetSize } from './kinds';

export const SMART_LIMIT: Record<WidgetSize, number> = { S: 0, M: 4, L: 6, F: 24 };
export const SMART_TILE_LIMIT: Record<WidgetSize, number> = { S: 0, M: 6, L: 9, F: 24 };

export function limitSections(sections: readonly SmartSection[], limit: number): SmartSection[] {
  const shown = sections.map(() => 0);
  let left = limit;
  let given = true;
  while (left > 0 && given) {
    given = false;
    sections.forEach((section, i) => {
      if (left === 0 || shown[i]! >= section.items.length) return;
      shown[i]! += 1;
      left -= 1;
      given = true;
    });
  }
  return sections
    .map((section, i) => ({ ...section, items: section.items.slice(0, shown[i]) }))
    .filter((section) => section.items.length > 0);
}
