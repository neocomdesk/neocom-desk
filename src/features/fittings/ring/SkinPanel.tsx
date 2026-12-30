import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { Checkbox, SegmentedControl } from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { ParagonGrid, type DesignPreview } from './ParagonGrid';
import { HullPreview, SkinGrid, SkinSwatch } from './SkinGrid';

type Source = 'game' | 'hub';

export interface ShipPaint extends Omit<DesignPreview, 'onPreview'> {
  skin: number | null;
  pickSkin: (materialSetId: number | null) => void;
  previewDesign: DesignPreview['onPreview'];
}

export interface LogosSetting {
  on: boolean;
  onChange: (on: boolean) => void;
}

interface SkinPanelProps {
  typeId: number;
  skins: readonly SkinChoice[];
  paint: ShipPaint;
  logos: LogosSetting | null;
  onSale: number;
}

export function SkinPanel({ typeId, skins, paint, logos, onSale }: SkinPanelProps) {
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
        <>
          {logos && (
            <label
              className={cx(
                'flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm',
                tappableRowClassName
              )}
            >
              <Checkbox
                checked={logos.on}
                onChange={(event) => logos.onChange(event.target.checked)}
              />
              <span className="min-w-0 flex-1">{t('fittings.ring.showLogos')}</span>
            </label>
          )}
          {(skins.length > 0 || onSale > 0) && (
            <SkinGrid
              typeId={typeId}
              skins={skins}
              current={design ? undefined : skin}
              onPick={paint.pickSkin}
              wearing={wearing}
            />
          )}
        </>
      )}
    </div>
  );
}
