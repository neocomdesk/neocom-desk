import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import type { ModuleKind } from '@neocomdesk/eve-ship-hologram';
import { ActionTile } from '@/components/ui/ActionTile';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { TypeIcon } from '@/components/ui/TypeIcon';
import {
  Descend,
  ModuleEffects,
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
  'hyphens-auto bg-transparent! normal-case! tracking-normal! hover:bg-line-bright/40! aria-pressed:bg-accent/20! aria-pressed:text-accent! aria-expanded:bg-accent/20! aria-expanded:text-accent!';

interface Stances {
  list: readonly DrawnStance[];
  current: DrawnStance | undefined;
  onPick: (stance: DrawnStance) => void;
}

interface Effects {
  list: readonly { kind: ModuleKind; typeId: number; on: boolean }[];
  onToggle: (kind: ModuleKind, on: boolean) => void;
  onAllOff: () => void;
}

const EFFECT_LABELS: Record<ModuleKind, true> = {
  guns: true,
  mining: true,
  tractorBeam: true,
  salvager: true,
  missiles: true,
  remoteRepair: true,
  capacitor: true,
  electronicWarfare: true,
  remoteBooster: true,
  scanner: true,
  entosis: true,
  propulsion: true,
  shieldBooster: true,
  shieldHardener: true,
  damageControl: true,
  commandBurst: true,
  cloak: true,
};
const effectLabel = (kind: string) =>
  `fittings.ring.view.effect.${Object.hasOwn(EFFECT_LABELS, kind) ? kind : 'other'}`;

const LOOSE_EFFECTS = { rail: 2, bar: 1 } as const;
const EFFECT_COLUMN_REM = 5.5;
const MAX_EFFECT_COLUMNS = { rail: 3, bar: 4, short: 7 } as const;

function effectColumns(total: number, bar: boolean, short: boolean) {
  const most = MAX_EFFECT_COLUMNS[short ? 'short' : bar ? 'bar' : 'rail'];
  if (total <= most) return total;
  return Math.min(Math.ceil(total / 2), most);
}

interface ShipViewControlsProps {
  bar: boolean;
  short: boolean;
  warp: { on: boolean; onToggle: () => void } | null;
  siege: { kind: SiegeKind; on: boolean; onToggle: () => void } | null;
  stances: Stances | null;
  effects: Effects;
  skin: { open: boolean; onToggle: () => void } | null;
  scene: { open: boolean; onToggle: () => void };
}

export function ShipViewControls({
  bar,
  short,
  warp,
  siege,
  stances,
  effects,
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
  const effectTiles = effects.list.map(({ kind, typeId, on }) => (
    <ActionTile
      key={kind}
      icon={<EffectIcon typeId={typeId} on={on} />}
      label={t(effectLabel(kind))}
      name={t(effectLabel(kind))}
      pressed={on}
      className={TILE_CLASS}
      onClick={() => effects.onToggle(kind, !on)}
    />
  ));
  const effectControls =
    effects.list.length > LOOSE_EFFECTS[bar ? 'bar' : 'rail'] ? (
      <EffectsMenu effects={effects} bar={bar} short={short}>
        {effectTiles}
      </EffectsMenu>
    ) : (
      effectTiles
    );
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
        label={t('fittings.ring.view.scene')}
        name={t('fittings.ring.view.scene')}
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
        {effectControls}
        {lookTiles}
      </div>
    );
  return (
    <div
      role="group"
      aria-label={t('fittings.ring.view.controls')}
      className="absolute top-1/2 left-[max(0.75rem,env(safe-area-inset-left))] flex max-h-[calc(100%-1.5rem)] w-28 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-xs border border-line bg-panel/85 p-1.5 backdrop-blur-sm"
    >
      {(warp || siege || stances || effects.list.length > 0) && (
        <RailGroup title={t('fittings.ring.view.actions')}>
          {warpTile}
          {siegeTile}
          {effectControls}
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

function EffectIcon({ typeId, on }: { typeId: number; on: boolean }) {
  return (
    <TypeIcon
      typeId={typeId}
      size={64}
      width={24}
      height={24}
      className={cx('mx-auto', !on && 'opacity-80 grayscale')}
    />
  );
}

function EffectsMenu({
  effects,
  bar,
  short,
  children,
}: {
  effects: Effects;
  bar: boolean;
  short: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const on = effects.list.filter((effect) => effect.on).length;
  const total = effects.list.length;
  const title = t('fittings.ring.view.modules');
  const columns = effectColumns(total, bar, short);
  const allOff = (
    <Button size="sm" className="shrink-0" disabled={on === 0} onClick={effects.onAllOff}>
      {t('fittings.ring.view.allOff')}
    </Button>
  );
  const Opens = bar ? OpensAbove : Descend;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <ActionTile
          icon={
            <span className="flex items-center justify-center gap-0.5">
              <ModuleEffects />
              <Opens className="size-2.5" />
            </span>
          }
          label={t('fittings.ring.view.modulesOn', { on, total })}
          name={t('fittings.ring.view.modulesOnName', { on, total })}
          className={TILE_CLASS}
        />
      </PopoverTrigger>
      <PopoverContent
        side={bar ? 'top' : 'right'}
        sideOffset={bar ? 4 : 12}
        collisionPadding={8}
        aria-label={title}
        className={cx('p-1.5', short && 'flex items-center gap-1.5')}
        style={{
          width: `min(calc(100vw - 1rem), ${(columns + (short ? 1 : 0)) * EFFECT_COLUMN_REM + 1}rem)`,
        }}
      >
        {!short && (
          <div className="flex items-center justify-between gap-2 pb-1 pl-1">
            <span aria-hidden="true" className={eyebrowClassName}>
              {title}
            </span>
            {allOff}
          </div>
        )}
        <div
          role="group"
          aria-label={title}
          className="grid min-w-0 flex-1 auto-rows-fr gap-1"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {children}
        </div>
        {short && allOff}
      </PopoverContent>
    </Popover>
  );
}
