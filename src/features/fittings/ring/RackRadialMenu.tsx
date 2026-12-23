import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Tooltip } from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { sectorPath } from '@/engine/fittings/ringLayout';
import type { ModuleAt } from '@/engine/fittings/fittingEdit';
import type { FittingSlotKind } from '@/engine/fittings/types';
import { useFittingItemActions } from '../fittingItemActions';

const SIZE = 220;
const MID = SIZE / 2;
const ACTION_ANGLES = [-60, 0, 60, 120, 180, 240] as const;
const ICON_RADIUS = 66;

type ActionKey = 'unfit' | 'online' | 'overload' | 'offline' | 'unload' | 'browse';

const ACTION_ORDER: readonly ActionKey[] = [
  'unfit',
  'online',
  'overload',
  'offline',
  'unload',
  'browse',
];

const ICONS: Record<ActionKey, ReactNode> = {
  unfit: <path d="M-7 0H5M1 -5L6 0L1 5M-8 -7V7" />,
  online: (
    <>
      <circle r="8" />
      <path d="M-4 0L-1 3L4 -3" />
    </>
  ),
  overload: <path d="M-7 -4Q-3 -8 0 -4T7 -4M-7 1Q-3 -3 0 1T7 1M-7 6Q-3 2 0 6T7 6" />,
  offline: (
    <>
      <circle r="8" />
      <circle r="2.5" />
    </>
  ),
  unload: <path d="M7 0H-5M-1 -5L-6 0L-1 5M8 -7V7M-9 -7V-3" />,
  browse: (
    <>
      <circle r="6" cx="-1" cy="-1" />
      <path d="M3.5 3.5L8 8" />
    </>
  ),
};

export function RackRadialMenu({
  rack,
  modules,
  anyCharged,
  side,
  style,
  onBrowse,
}: {
  rack: FittingSlotKind;
  modules: readonly ModuleAt[];
  anyCharged: boolean;
  side: 'top' | 'bottom' | 'left' | 'right';
  style: React.CSSProperties;
  onBrowse: () => void;
}) {
  const { t } = useTranslation();
  const actions = useFittingItemActions();
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState<ActionKey | null>(null);
  if (actions === null) return null;
  const rackLabel = t(`fittings.list.rack.${rack}`);

  const disabled: Record<ActionKey, boolean> = {
    unfit: modules.length === 0,
    online: modules.length === 0,
    overload: modules.length === 0,
    offline: modules.length === 0,
    unload: !anyCharged,
    browse: false,
  };
  const run: Record<ActionKey, () => void> = {
    unfit: () => actions.removeGroup(modules),
    online: () => actions.setGroupState(modules, 'online'),
    overload: () => actions.setGroupState(modules, 'overload'),
    offline: () => actions.setGroupState(modules, 'offline'),
    unload: () => actions.unloadGroup(modules),
    browse: onBrowse,
  };
  const choose = (key: ActionKey) => {
    if (disabled[key]) return;
    run[key]();
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setHot(null);
      }}
    >
      <Tooltip content={t('fittings.ring.rackMenu.open', { rack: rackLabel })}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-rack-menu={rack}
            aria-label={t('fittings.ring.rackMenu.open', { rack: rackLabel })}
            className={cx(
              'absolute flex cursor-pointer items-center justify-center rounded-full text-text-dim hover:text-text',
              open ? 'text-accent' : '',
              focusRingClassName
            )}
            style={style}
          >
            <svg viewBox="-16 -16 32 32" aria-hidden="true" className="h-full w-full">
              <path
                d="M-4 -12A12.5 12.5 0 0 1 4 -12M12 -4A12.5 12.5 0 0 1 12 4M4 12A12.5 12.5 0 0 1 -4 12M-12 4A12.5 12.5 0 0 1 -12 -4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent
        aria-label={t('fittings.ring.rackMenu.label', { rack: rackLabel })}
        side={side}
        sideOffset={-6}
        className="w-auto overflow-visible border-0 bg-transparent p-0 shadow-none"
      >
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="menu"
          aria-label={t('fittings.ring.rackMenu.label', { rack: rackLabel })}
        >
          {ACTION_ORDER.map((key, index) => {
            const angle = ACTION_ANGLES[index];
            const on = hot === key;
            const icon = {
              x: MID + ICON_RADIUS * Math.sin((angle * Math.PI) / 180),
              y: MID - ICON_RADIUS * Math.cos((angle * Math.PI) / 180),
            };
            return (
              <g
                key={key}
                role="menuitem"
                tabIndex={disabled[key] ? -1 : 0}
                aria-disabled={disabled[key] || undefined}
                aria-label={t(`fittings.ring.rackMenu.${key}`)}
                className={cx(
                  'outline-none',
                  disabled[key] ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
                )}
                onPointerEnter={() => setHot(key)}
                onPointerLeave={() => setHot(null)}
                onFocus={() => setHot(key)}
                onBlur={() => setHot(null)}
                onClick={() => choose(key)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    choose(key);
                  }
                }}
              >
                <path
                  d={sectorPath(MID, MID, angle, 38, 96, 56)}
                  className={on ? 'fill-accent stroke-accent-dim' : 'fill-accent-dim/70 stroke-bg'}
                  strokeWidth="2"
                />
                <g
                  transform={`translate(${icon.x} ${icon.y})`}
                  fill="none"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={on ? 'stroke-bg' : 'stroke-text'}
                >
                  {ICONS[key]}
                </g>
              </g>
            );
          })}
          <text
            x={MID}
            y={MID + 4}
            textAnchor="middle"
            className="pointer-events-none fill-text text-sm font-semibold"
          >
            {hot ? t(`fittings.ring.rackMenu.${hot}`) : rackLabel}
          </text>
        </svg>
      </PopoverContent>
    </Popover>
  );
}
