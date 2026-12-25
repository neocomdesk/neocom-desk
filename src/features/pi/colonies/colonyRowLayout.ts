export const ROW_GRID =
  'grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 xl:grid-cols-[minmax(16rem,2.2fr)_13rem_minmax(0,2fr)_9rem]';
export const WHEN_CELL = 'order-3 col-span-2 text-xs tabular-nums xl:order-2 xl:col-span-1';
export const TODO_CELL = 'order-4 col-span-2 min-w-0 max-xl:empty:hidden xl:order-3 xl:col-span-1';
export const FIGURE_CELL =
  'order-2 self-start pt-0.5 text-right text-xs tabular-nums xl:order-4 xl:self-center xl:pt-0';

export function colonyRowId(characterId: number, planetId: number): string {
  return `pi-colony-${characterId}-${planetId}`;
}
