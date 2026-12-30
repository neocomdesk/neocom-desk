import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { SearchInput } from '@/components/ui';
import { cx } from '@/lib/cx';
import { typeRenderUrl } from '@/lib/eveImages';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadSkinSwatches } from '@/sde/loadSde';
import { PREVIEW_CLASS, PreviewTileGrid } from './PreviewTileGrid';
import { SkinOfferStrip } from './SkinOfferStrip';

export const SEARCH_FROM = 9;

interface SkinGridProps {
  typeId: number;
  skins: readonly SkinChoice[];
  current: number | null | undefined;
  onPick: (materialSetId: number | null) => void;
  wearing: boolean;
}

const swatchImage = ([primary, secondary, hull, window]: readonly string[]) =>
  `linear-gradient(135deg, ${primary} 0 50%, ${secondary} 50% 74%, ${hull} 74% 90%, ${window} 90%)`;

export function SkinSwatch({ materialSetId }: { materialSetId: number }) {
  const colors = useAsyncLoad(loadSkinSwatches).data?.[String(materialSetId)];
  return (
    <span
      aria-hidden="true"
      className={cx(PREVIEW_CLASS, 'bg-panel-2')}
      style={colors && { backgroundImage: swatchImage(colors) }}
    />
  );
}

export function HullPreview({ typeId }: { typeId: number }) {
  return (
    <img
      src={typeRenderUrl(typeId, 128)}
      alt=""
      loading="lazy"
      className={cx(PREVIEW_CLASS, 'bg-bg object-cover')}
    />
  );
}

export function SkinGrid({ typeId, skins, current, onPick, wearing }: SkinGridProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const worn = skins.find((skin) => skin.materialSetId === current);
  const needle = query.trim().toLocaleLowerCase();
  const tiles = [
    {
      key: 'default',
      id: null,
      name: t('fittings.ring.defaultSkin'),
      preview: <HullPreview typeId={typeId} />,
    },
    ...skins.map((skin) => ({
      key: skin.skinId,
      id: skin.materialSetId,
      name: skin.name,
      preview: <SkinSwatch materialSetId={skin.materialSetId} />,
    })),
  ].filter(({ name }) => name.toLocaleLowerCase().includes(needle));
  return (
    <div className="space-y-2">
      {skins.length >= SEARCH_FROM && (
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={t('fittings.ring.view.searchSkins')}
          placeholder={t('fittings.ring.view.searchSkins')}
        />
      )}
      {tiles.length === 0 && (
        <p role="status" className="text-sm text-text-dim">
          {t('fittings.ring.view.noSkinMatch')}
        </p>
      )}
      <PreviewTileGrid
        label={t('fittings.ring.shipSkin')}
        tiles={tiles}
        current={current}
        onPick={onPick}
        busy={wearing}
        footed
      />
      {worn && <SkinOfferStrip key={worn.materialSetId} typeId={typeId} skin={worn} />}
    </div>
  );
}
