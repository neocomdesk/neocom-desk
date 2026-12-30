import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { SegmentedControl } from '@/components/ui';
import { ParagonGrid, type DesignPreview } from './ParagonGrid';
import { HullPreview, SkinGrid, SkinSwatch } from './SkinGrid';

type Source = 'game' | 'hub';

export interface ShipPaint extends Omit<DesignPreview, 'onPreview'> {
  skin: number | null;
  pickSkin: (materialSetId: number | null) => void;
  previewDesign: DesignPreview['onPreview'];
}

interface SkinPanelProps {
  typeId: number;
  skins: readonly SkinChoice[];
  paint: ShipPaint;
  onSale: number;
}

export function SkinPanel({ typeId, skins, paint, onSale }: SkinPanelProps) {
  const { t } = useTranslation();
  const { skin, design, report, wearing } = paint;
  const [picked, setPicked] = useState<Source | null>(null);
  const source =
    onSale === 0 ? 'game' : (picked ?? (design || skins.length === 0 ? 'hub' : 'game'));
  return (
    <div className="space-y-2">
      {onSale > 0 && (
        <SegmentedControl
          fill
          label={t('fittings.ring.hub.source')}
          options={[
            { value: 'game', label: t('fittings.ring.hub.game') },
            { value: 'hub', label: t('fittings.ring.hub.count', { total: onSale }) },
          ]}
          value={source}
          onChange={setPicked}
        />
      )}
      {source === 'hub' ? (
        <ParagonGrid
          typeId={typeId}
          own={{
            name:
              skins.find((choice) => choice.materialSetId === skin)?.name ??
              t('fittings.ring.defaultSkin'),
            preview:
              skin === null ? <HullPreview typeId={typeId} /> : <SkinSwatch materialSetId={skin} />,
          }}
          design={design}
          report={report}
          wearing={wearing}
          onPreview={(next) => {
            setPicked('hub');
            paint.previewDesign(next);
          }}
        />
      ) : (
        <SkinGrid
          typeId={typeId}
          skins={skins}
          current={design ? undefined : skin}
          onPick={paint.pickSkin}
          wearing={wearing}
        />
      )}
    </div>
  );
}
