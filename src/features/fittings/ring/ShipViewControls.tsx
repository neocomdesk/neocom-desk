import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import { ActionTile } from '@/components/ui/ActionTile';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import {
  OpensAbove,
  ShipScene,
  ShipSkin,
  SiegeMode,
  StanceDefense,
  StancePropulsion,
  StanceSharpshooter,
  Warp,
} from '@/components/ui/icons';
import type { SiegeKind } from '@/engine/fittings/siege';
import type { DrawnStance } from '@/engine/fittings/tacticalModes';
import { cx } from '@/lib/cx';

const STANCE_ICON: Record<DrawnStance, ReactNode> = {
  defense: <StanceDefense />,
  propulsion: <StancePropulsion />,
  sharpshooter: <StanceSharpshooter />,
};

const TILE_CLASS =
  'bg-transparent! normal-case! tracking-normal! hover:bg-line-bright/40! aria-pressed:bg-accent/20! aria-pressed:text-accent! aria-expanded:bg-accent/20! aria-expanded:text-accent!';

interface Stances {
  list: readonly DrawnStance[];
  current: DrawnStance | undefined;
  onPick: (stance: DrawnStance) => void;
}

interface ShipViewControlsProps {
  bar: boolean;
  warp: { on: boolean; onToggle: () => void } | null;
  siege: { kind: SiegeKind; on: boolean; onToggle: () => void } | null;
  stances: Stances | null;
  skin: { open: boolean; onToggle: () => void } | null;
  scene: { open: boolean; onToggle: () => void };
}

export function ShipViewControls({
  bar,
  warp,
  siege,
  stances,
  skin,
  scene,
}: ShipViewControlsProps) {
  const { t } = useTranslation();
  const warpTile = warp && (
    <ActionTile
      icon={<Warp />}
      label={t('fittings.ring.view.warp')}
      name={t('fittings.ring.warpShip')}
      pressed={warp.on}
      className={TILE_CLASS}
      onClick={warp.onToggle}
    />
  );
  const siegeTile = siege && (
    <ActionTile
      icon={<SiegeMode />}
      label={t(`fittings.ring.view.siegeShort.${siege.kind}`)}
      name={t(`fittings.ring.view.siegeName.${siege.kind}`)}
      pressed={siege.on}
      className={TILE_CLASS}
      onClick={siege.onToggle}
    />
  );
  const stanceTiles = stances?.list.map((stance) => (
    <ActionTile
      key={stance}
      icon={STANCE_ICON[stance]}
      label={t(`fittings.ring.view.stanceShort.${stance}`)}
      name={t(`fittings.mode.kind.${stance}`)}
      pressed={stance === stances.current}
      className={TILE_CLASS}
      onClick={() => stances.onPick(stance)}
    />
  ));
  const lookTiles = (
    <>
      {skin && (
        <ActionTile
          icon={<ShipSkin />}
          label={t('fittings.ring.shipSkin')}
          name={t('fittings.ring.shipSkin')}
          aria-haspopup="dialog"
          aria-expanded={skin.open}
          className={TILE_CLASS}
          onClick={skin.onToggle}
        />
      )}
      <ActionTile
        icon={<ShipScene />}
        label={t('fittings.ring.background')}
        name={t('fittings.ring.background')}
        aria-haspopup="dialog"
        aria-expanded={scene.open}
        className={TILE_CLASS}
        onClick={scene.onToggle}
      />
    </>
  );
  if (bar)
    return (
      <div
        role="group"
        aria-label={t('fittings.ring.view.controls')}
        className="grid shrink-0 auto-cols-fr grid-flow-col gap-1 border-t border-line bg-panel/90 p-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        {warpTile}
        {siegeTile}
        {stances && <StanceMenu stances={stances}>{stanceTiles}</StanceMenu>}
        {lookTiles}
      </div>
    );
  return (
    <div
      role="group"
      aria-label={t('fittings.ring.view.controls')}
      className="absolute top-1/2 left-[max(0.75rem,env(safe-area-inset-left))] flex max-h-[calc(100%-1.5rem)] w-28 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-xs border border-line bg-panel/85 p-1.5 backdrop-blur-sm"
    >
      {(warp || siege || stances) && (
        <RailGroup title={t('fittings.ring.view.actions')}>
          {warpTile}
          {siegeTile}
          {stances && <RailGroup title={t('fittings.ring.view.stance')}>{stanceTiles}</RailGroup>}
        </RailGroup>
      )}
      <RailGroup title={t('fittings.ring.view.look')}>{lookTiles}</RailGroup>
    </div>
  );
}

function RailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex shrink-0 flex-col gap-1">
      <span aria-hidden="true" className={cx(eyebrowClassName, 'text-center')}>
        {title}
      </span>
      {children}
    </div>
  );
}

function StanceMenu({ stances, children }: { stances: Stances; children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const current = stances.current ?? stances.list[0]!;
  const label = t('fittings.ring.view.stance');
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ActionTile
          icon={
            <span className="flex items-center justify-center gap-0.5">
              {STANCE_ICON[current]}
              <OpensAbove className="size-2.5" />
            </span>
          }
          label={t(`fittings.ring.view.stanceShort.${current}`)}
          name={`${label}: ${t(`fittings.mode.kind.${current}`)}`}
          className={TILE_CLASS}
        />
      </PopoverTrigger>
      <PopoverContent side="top" aria-label={label} className="w-72 p-1">
        <div
          role="group"
          aria-label={label}
          className="grid grid-cols-3 gap-1"
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}
