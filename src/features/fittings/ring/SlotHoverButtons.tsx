import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { RING_INNER_RADIUS, ringPoint } from '@/engine/fittings/ringLayout';
import { pct } from './ringFormat';

const BUTTON_SIZE = 28;
const BUTTON_SPACING_DEG = 9.5;
const BUTTON_INSET = 20;

export interface SlotHoverAction {
  key: 'info' | 'power' | 'unfit';
  label: string;
  run: () => void;
}

const ICONS: Record<SlotHoverAction['key'], ReactNode> = {
  info: <path d="M0 -3.4V-2.6M0 -0.6V3.2" />,
  power: <path d="M0 -3.6V0M-2.8 -2A3.8 3.8 0 1 0 2.8 -2" />,
  unfit: <path d="M-3 -3L3 3M3 -3L-3 3" />,
};

export function SlotHoverButtons({
  angle,
  centre,
  actions,
  onHold,
}: {
  angle: number;
  centre: number;
  actions: readonly SlotHoverAction[];
  onHold: (held: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('fittings.ring.hoverButtons')}>
      {actions.map((action, index) => {
        const at = ringPoint(
          angle + (index - (actions.length - 1) / 2) * BUTTON_SPACING_DEG,
          RING_INNER_RADIUS - BUTTON_INSET
        );
        return (
          <Tooltip key={action.key} content={action.label}>
            <button
              type="button"
              data-slot-action={action.key}
              aria-label={action.label}
              className={`absolute flex cursor-pointer items-center justify-center rounded-full border border-line-bright bg-bg/90 text-text hover:border-accent hover:text-accent ${focusRingClassName}`}
              style={{
                left: pct(centre + at.x - BUTTON_SIZE / 2),
                top: pct(centre + at.y - BUTTON_SIZE / 2),
                width: pct(BUTTON_SIZE),
                height: pct(BUTTON_SIZE),
              }}
              onPointerEnter={() => onHold(true)}
              onPointerLeave={() => onHold(false)}
              onClick={action.run}
            >
              <svg viewBox="-6 -6 12 12" aria-hidden="true" className="h-3/5 w-3/5">
                <g
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {ICONS[action.key]}
                </g>
              </svg>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
