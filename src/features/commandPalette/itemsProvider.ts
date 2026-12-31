import { factionNameOf } from '@/features/fittings/shipTree/shipTreeModel';
import { isOnline } from '@/stores/network';
import type { MarketTypeEntry } from '@/sde/marketTypes';
import type { ShipTreeData, ShipTreeShip } from '@/sde/types';
import type { PaletteAsset, PaletteAssetsScope } from './assetsProvider';
import { orderActions, type ActionChoice, type EntityActionId } from './entityActions';
import { buildItemIndex, searchItems, type ItemIndex, type SearchableItem } from './itemSearch';
import type { MarketItemCatalogue } from './marketItems';
import { GROUP_LIMIT, type PaletteProvider, type PaletteResult } from './types';

export const ITEMS_MIN_QUERY_LENGTH = 2;
export const MARKET_ONLY_MIN_QUERY_LENGTH = 3;

export interface NamedStock {
  readonly typeId: number;
  readonly name: string;
  readonly quantity: number;
}

export interface ItemsProviderOptions {
  readonly catalogue: MarketItemCatalogue;
  readonly loadShipTree: () => Promise<ShipTreeData>;
  readonly loadBuildable: () => Promise<ReadonlyMap<number, { readonly blueprintTypeID: number }>>;
  readonly assets: readonly PaletteAsset[];
  readonly assetsScope?: PaletteAssetsScope;
  readonly corpStock: readonly NamedStock[];
  readonly plannedBlueprintIds: ReadonlySet<number>;
  readonly settings: { readonly ship: ActionChoice; readonly item: ActionChoice };
  readonly pageAction: EntityActionId | null;
  readonly actionLabel: (id: EntityActionId, planned: boolean) => string;
  readonly ownedText: (quantity: number) => string;
  readonly corpText: (quantity: number) => string;
  readonly run: (id: EntityActionId, item: { typeId: number; name: string }) => void;
}

interface Loaded {
  readonly index: ItemIndex;
  readonly ships: ReadonlyMap<number, ShipTreeShip>;
  readonly tree: ShipTreeData | null;
  readonly market: ReadonlySet<number>;
  readonly buildable: ReadonlyMap<number, { readonly blueprintTypeID: number }>;
  readonly marketFailure: unknown;
}

export function createItemsProvider(options: ItemsProviderOptions): PaletteProvider {
  const owned = new Map(options.assets.map((asset) => [asset.typeId, asset]));
  const corp = new Map(options.corpStock.map((stock) => [stock.typeId, stock]));
  let loaded: Loaded | null = null;
  let pending: Promise<Loaded> | null = null;

  function assemble(
    market: PromiseSettledResult<readonly MarketTypeEntry[]>,
    tree: PromiseSettledResult<ShipTreeData>,
    buildable: PromiseSettledResult<ReadonlyMap<number, { readonly blueprintTypeID: number }>>
  ): Loaded {
    const catalogue = market.status === 'fulfilled' ? market.value : [];
    const shipTree = tree.status === 'fulfilled' ? tree.value : null;
    const ships = new Map(shipTree?.ships.map((ship) => [ship.typeID, ship]));
    const names = new Map<number, string>();
    for (const source of [corp.values(), owned.values(), ships.values()]) {
      for (const entry of source) {
        if (entry.name !== '') {
          names.set('typeId' in entry ? entry.typeId : entry.typeID, entry.name);
        }
      }
    }
    for (const { typeId, name } of catalogue) names.set(typeId, name);
    return {
      index: buildItemIndex(
        [...names].map(([typeId, name]) => ({ typeId, name, isShip: ships.has(typeId) }))
      ),
      ships,
      tree: shipTree,
      market: new Set(catalogue.map((entry) => entry.typeId)),
      buildable: buildable.status === 'fulfilled' ? buildable.value : new Map(),
      marketFailure: market.status === 'rejected' ? market.reason : null,
    };
  }

  function toResult(data: Loaded, item: SearchableItem): PaletteResult {
    const { typeId, name } = item;
    const ship = data.ships.get(typeId);
    const ownedQuantity = owned.get(typeId)?.quantity ?? 0;
    const corpQuantity = corp.get(typeId)?.quantity ?? 0;
    const blueprint = data.buildable.get(typeId);
    const available: EntityActionId[] = ['info'];
    if (data.market.has(typeId)) available.push('market');
    if (ship) available.push('fit');
    if (ownedQuantity > 0) available.push('assets');
    if (corpQuantity > 0) available.push('corpAssets');
    if (blueprint) available.push('build');
    const kind = ship ? 'ship' : 'item';
    const planned =
      blueprint !== undefined && options.plannedBlueprintIds.has(blueprint.blueprintTypeID);
    const actions = orderActions(available, {
      kind,
      setting: options.settings[kind],
      page: options.pageAction,
    }).map((id) => ({
      id,
      label: options.actionLabel(id, planned),
      run: () => options.run(id, { typeId, name }),
    }));
    const sublabel = [
      ship && data.tree?.groups[String(ship.treeGroupID)]?.name,
      ship && data.tree && factionNameOf(data.tree.factions, ship.factionID),
      ownedQuantity > 0 && options.ownedText(ownedQuantity),
      corpQuantity > 0 && options.corpText(corpQuantity),
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      id: String(typeId),
      label: name,
      sublabel: sublabel || undefined,
      run: () => actions[0]!.run(),
      actions,
    };
  }

  function answer(data: Loaded, query: string): PaletteResult[] {
    const marketOnly = query.trim().length >= MARKET_ONLY_MIN_QUERY_LENGTH;
    const index = marketOnly
      ? data.index
      : data.index.filter((item) => item.isShip || owned.has(item.typeId) || corp.has(item.typeId));
    const results = searchItems(index, query, GROUP_LIMIT).map((item) => toResult(data, item));
    if (results.length === 0 && data.marketFailure !== null) throw data.marketFailure;
    return results;
  }

  return {
    id: 'items',
    labelKey: 'commandPalette.groups.items',
    order: 3,
    minQueryLength: ITEMS_MIN_QUERY_LENGTH,
    scope:
      options.assetsScope && options.assetsScope.total > 0
        ? {
            scope: 'all',
            total: options.assetsScope.total,
            missing: options.assetsScope.missing,
          }
        : undefined,
    get errorKey() {
      return isOnline() ? undefined : 'commandPalette.itemSearchNeedsDownload';
    },
    search: (query) => {
      if (loaded && loaded.marketFailure === null) return answer(loaded, query);
      pending ??= Promise.allSettled([
        options.catalogue.load(),
        options.loadShipTree(),
        options.loadBuildable(),
      ]).then((settled) => assemble(...settled));
      return pending.then((data) => {
        loaded = data;
        return answer(data, query);
      });
    },
  };
}
