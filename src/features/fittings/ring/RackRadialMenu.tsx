import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Tooltip } from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { ringPoint, sectorPath } from '@/engine/fittings/ringLayout';
import type { ModuleAt } from '@/engine/fittings/fittingEdit';
import { useFittingItemActions } from '../fittingItemActions';

const SIZE = 220;
const MID = SIZE / 2;
const WEDGE_INNER_RADIUS = 38;
const WEDGE_OUTER_RADIUS = 96;
const WEDGE_WIDTH_DEG = 56;
const ICON_RADIUS = 66;

type ActionKey = 'unfit' | 'online' | 'overload' | 'offline' | 'unload' | 'browse';

const ACTIONS: readonly { key: ActionKey; angle: number; icon: ReactNode }[] = [
  { key: 'unfit', angle: -60, icon: <path d="M-7 0H5M1 -5L6 0L1 5M-8 -7V7" /> },
  {
    key: 'online',
    angle: 0,
    icon: (
      <>
        <circle r="8" />
        <path d="M-4 0L-1 3L4 -3" />
      </>
    ),
  },
  {
    key: 'overload',
    angle: 60,
    icon: <path d="M-7 -4Q-3 -8 0 -4T7 -4M-7 1Q-3 -3 0 1T7 1M-7 6Q-3 2 0 6T7 6" />,
  },
  {
    key: 'offline',
    angle: 120,
    icon: (
      <>
        <circle r="8" />
        <circle r="2.5" />
      </>
    ),
  },
  { key: 'unload', angle: 180, icon: <path d="M7 0H-5M-1 -5L-6 0L-1 5M8 -7V7M-9 -7V-3" /> },
  {
    key: 'browse',
    angle: 240,
    icon: (
      <>
        <circle r="6" cx="-1" cy="-1" />
        <path d="M3.5 3.5L8 8" />
      </>
    ),
  },
];

export function RackRadialMenu({
  rack,
  angle,
  modules,
  anyCharged,
  rackFull,
  style,
  onBrowse,
}: {
  rack: 'high' | 'medium' | 'low';
  angle: number;
  modules: readonly ModuleAt[];
  anyCharged: boolean;
  rackFull: boolean;
  style: React.CSSProperties;
  onBrowse: () => void;
}) {
  const { t } = useTranslation();
  const actions = useFittingItemActions();
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState<ActionKey | null>(null);
  const [buttonHeight, setButtonHeight] = useState(0);
  if (actions === null) return null;
  const rackLabel = t(`fittings.list.rack.${rack}`);
  const toward = ringPoint(angle, 1);

  const disabled: Record<ActionKey, boolean> = {
    unfit: modules.length === 0,
    online: modules.length === 0,
    overload: modules.length === 0,
    offline: modules.length === 0,
    unload: !anyCharged,
    browse: rackFull,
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
            ref={(node) => {
              if (node) setButtonHeight(node.offsetHeight);
            }}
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
        side="bottom"
        align="start"
        sideOffset={-toward.y * WEDGE_OUTER_RADIUS - SIZE / 2 - buttonHeight / 2}
        alignOffset={buttonHeight / 2 - SIZE / 2 - toward.x * WEDGE_OUTER_RADIUS}
        avoidCollisions={false}
        className="w-auto overflow-visible border-0 bg-transparent p-0 shadow-none"
      >
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="menu"
          aria-label={t('fittings.ring.rackMenu.label', { rack: rackLabel })}
        >
          {ACTIONS.map(({ key, angle, icon }) => {
            const on = hot === key;
            const at = ringPoint(angle, ICON_RADIUS);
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
                    return;
                  }
                  const step =
                    event.key === 'ArrowRight' || event.key === 'ArrowDown'
                      ? 1
                      : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                        ? -1
                        : 0;
                  if (step === 0) return;
                  event.preventDefault();
                  const items = Array.from(
                    event.currentTarget.ownerSVGElement?.querySelectorAll<SVGGElement>(
                      '[role="menuitem"]:not([aria-disabled])'
                    ) ?? []
                  );
                  const next = items.indexOf(event.currentTarget) + step;
                  items[(next + items.length) % items.length]?.focus();
                }}
              >
                <path
                  d={sectorPath(
                    MID,
                    MID,
                    angle,
                    WEDGE_INNER_RADIUS,
                    WEDGE_OUTER_RADIUS,
                    WEDGE_WIDTH_DEG
                  )}
                  className={on ? 'fill-accent stroke-accent-dim' : 'fill-accent-dim/70 stroke-bg'}
                  strokeWidth="2"
                />
                <g
                  transform={`translate(${MID + at.x} ${MID + at.y})`}
                  fill="none"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={on ? 'stroke-bg' : 'stroke-text'}
                >
                  {icon}
                </g>
              </g>
            );
          })}
          <circle
            cx={MID}
            cy={MID}
            r={WEDGE_INNER_RADIUS - 2}
            className="pointer-events-none fill-bg/90 stroke-line-bright"
          />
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
