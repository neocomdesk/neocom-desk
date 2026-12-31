import type { MarketTypeEntry } from '@/sde/marketTypes';
import type { ShipTreeData } from '@/sde/types';

export type Buildable = ReadonlyMap<number, { readonly blueprintTypeID: number }>;

export interface ItemData {
  readonly catalogue: readonly MarketTypeEntry[];
  readonly tree: ShipTreeData | null;
  readonly buildable: Buildable;
  readonly marketFailure: unknown;
}

export interface ItemSources {
  peek(): ItemData | null;
  load(): Promise<ItemData>;
}

export function createItemSources(loaders: {
  readonly loadCatalogue: () => Promise<readonly MarketTypeEntry[]>;
  readonly loadShipTree: () => Promise<ShipTreeData>;
  readonly loadBuildable: () => Promise<Buildable>;
}): ItemSources {
  let complete: ItemData | null = null;
  let pending: Promise<ItemData> | null = null;

  async function read(): Promise<ItemData> {
    const [market, tree, buildable] = await Promise.allSettled([
      loaders.loadCatalogue(),
      loaders.loadShipTree(),
      loaders.loadBuildable(),
    ]);
    const data: ItemData = {
      catalogue: market.status === 'fulfilled' ? market.value : [],
      tree: tree.status === 'fulfilled' ? tree.value : null,
      buildable: buildable.status === 'fulfilled' ? buildable.value : new Map(),
      marketFailure: market.status === 'rejected' ? market.reason : null,
    };
    if ([market, tree, buildable].every((result) => result.status === 'fulfilled')) {
      complete = data;
    } else {
      pending = null;
    }
    return data;
  }

  return {
    peek: () => complete,
    load: () => (pending ??= read()),
  };
}
