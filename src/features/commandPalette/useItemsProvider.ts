import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { isManufacturingPlan } from '@/features/industry/inventionPlan';
import { loadBlueprintCatalog } from '@/features/industry/blueprintCatalog';
import { assetsSearchHref } from '@/features/assets/assetsSearchHref';
import { openItemInfo } from '@/stores/itemInfoModal';
import { loadShipTree } from '@/sde/loadSde';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { formatCount } from '@/lib/formatCount';
import { useItemActionSetting, useShipActionSetting } from './actionSettings';
import { loadPaletteAssets, type PaletteAsset } from './assetsProvider';
import { loadCorpStock } from './corpStock';
import { ACTION_LABEL_KEYS, pageActionFor } from './entityActions';
import { createItemSources } from './itemSources';
import { createItemsProvider, type NamedStock } from './itemsProvider';
import { marketItemCatalogue } from './marketItems';
import type { PaletteProvider } from './types';
import { useCorpViewCapabilities } from '@/features/corp/useCorpViewCapabilities';
import { useCharacters } from '@/features/character/useCharacters';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { marketItemUrl } from '@/engine/market/urlState';

const NO_ASSETS: readonly PaletteAsset[] = [];
const NO_STOCK: readonly NamedStock[] = [];
const NO_PLANNED: ReadonlySet<number> = new Set();

async function loadBuildable() {
  return (await loadBlueprintCatalog()).byProductTypeID;
}

async function loadPlannedBlueprintIds(): Promise<ReadonlySet<number>> {
  const plans = await db.buildPlans.toArray();
  return new Set(plans.filter(isManufacturingPlan).map((plan) => plan.blueprintTypeID));
}

export function useItemsProvider(): PaletteProvider {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const shipWindowOpen =
    location.pathname === '/ships/tree' && new URLSearchParams(location.search).has('ship');
  const capabilities = useCorpViewCapabilities();
  const characters = useCharacters();
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const [sources] = useState(() =>
    createItemSources({
      loadCatalogue: () => marketItemCatalogue.load({ retry: true }),
      loadShipTree,
      loadBuildable,
    })
  );
  const assetData = useLiveQuery(loadPaletteAssets, []);
  const assets = assetData?.assets ?? NO_ASSETS;
  const assetsScope = assetData?.scope;
  const corporationId = capabilities.canReadAssets
    ? characters.find((c) => c.characterId === activeCharacterId)?.corporationId
    : undefined;
  const corpStock = useLiveQuery(
    () =>
      activeCharacterId === null || corporationId === undefined
        ? Promise.resolve(NO_STOCK)
        : loadCorpStock(activeCharacterId, corporationId),
    [activeCharacterId, corporationId],
    NO_STOCK
  );
  const plannedBlueprintIds = useLiveQuery(loadPlannedBlueprintIds, [], NO_PLANNED);
  const shipSetting = useShipActionSetting((state) => state.value);
  const itemSetting = useItemActionSetting((state) => state.value);
  useHydratedStore(useShipActionSetting, useItemActionSetting);
  return useMemo(
    () =>
      createItemsProvider({
        sources,
        assets,
        assetsScope,
        corpStock,
        plannedBlueprintIds,
        settings: { ship: shipSetting, item: itemSetting },
        pageAction: pageActionFor(location.pathname),
        actionLabel: (id, planned) =>
          t(id === 'build' && planned ? 'commandPalette.actions.openPlan' : ACTION_LABEL_KEYS[id]),
        ownedText: (quantity) => t('commandPalette.youOwn', { quantity: formatCount(quantity) }),
        corpText: (quantity) => t('commandPalette.corpHas', { quantity: formatCount(quantity) }),
        run: (id, { typeId, name }) => {
          switch (id) {
            case 'fit':
              void navigate(`/ships/tree?ship=${typeId}&tab=fitting`, { replace: shipWindowOpen });
              break;
            case 'info':
              openItemInfo(typeId, name);
              break;
            case 'market':
              void navigate(marketItemUrl(typeId, location.search));
              break;
            case 'assets':
              void navigate(assetsSearchHref(name, true));
              break;
            case 'corpAssets':
              void navigate(`/corp/assets?${new URLSearchParams({ q: name }).toString()}`);
              break;
            case 'build':
              void navigate(`/industry?product=${typeId}`);
              break;
          }
        },
      }),
    [
      assets,
      assetsScope,
      corpStock,
      plannedBlueprintIds,
      shipSetting,
      itemSetting,
      location.pathname,
      location.search,
      shipWindowOpen,
      sources,
      navigate,
      t,
    ]
  );
}
