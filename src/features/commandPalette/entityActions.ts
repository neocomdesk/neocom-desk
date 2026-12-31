export const ENTITY_ACTION_IDS = [
  'fit',
  'info',
  'market',
  'assets',
  'corpAssets',
  'build',
] as const;

export const ACTION_LABEL_KEYS = {
  fit: 'commandPalette.actions.fit',
  info: 'commandPalette.actions.info',
  market: 'commandPalette.actions.market',
  assets: 'commandPalette.actions.assets',
  corpAssets: 'commandPalette.actions.corpAssets',
  build: 'commandPalette.actions.newPlan',
} as const;

export type EntityActionId = (typeof ENTITY_ACTION_IDS)[number];
export type EntityKind = 'ship' | 'item';
export type ActionChoice = EntityActionId | 'auto';

const FALLBACK: Record<EntityKind, readonly EntityActionId[]> = {
  ship: ['fit', 'info'],
  item: ['info'],
};

const PAGE_ACTIONS: readonly (readonly [RegExp, EntityActionId | null])[] = [
  [/^\/corp\/assets(\/|$)/, 'corpAssets'],
  [/^\/assets(\/|$)/, 'assets'],
  [/^\/market\/lp-store(\/|$)/, null],
  [/^\/market(\/|$)/, 'market'],
  [/^\/industry(\/(plans|groups)(\/|$)|\/?$)/, 'build'],
  [/^\/ships(\/|$)/, 'fit'],
];

export function pageActionFor(pathname: string): EntityActionId | null {
  return PAGE_ACTIONS.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;
}

export function orderActions(
  available: readonly EntityActionId[],
  { kind, setting, page }: { kind: EntityKind; setting: ActionChoice; page: EntityActionId | null }
): EntityActionId[] {
  const preferred = [setting, page, ...FALLBACK[kind]].find((id) =>
    available.some((candidate) => candidate === id)
  );
  const rest = ENTITY_ACTION_IDS.filter((id) => id !== preferred && available.includes(id));
  return preferred === undefined || preferred === null || preferred === 'auto'
    ? rest
    : [preferred, ...rest];
}
