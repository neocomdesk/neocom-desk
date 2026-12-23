import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { Panel } from '@/components/ui';
import {
  RING_INNER_RADIUS,
  RING_OUTER_RADIUS,
  RING_RACKS,
  RING_VIEW,
  ringPoint,
  ringSlotAngle,
  type RingRack,
} from '@/engine/fittings/ringLayout';
import { NewComponent } from './NewComponent';

const C = RING_VIEW / 2;
const WEDGE_DEG = 10.2;
const ICON = (id: number) => `https://images.evetech.net/types/${id}/icon?size=64`;

type Fit = Partial<Record<RingRack, Record<number, number>>>;
const FIT: Fit = {
  high: { 0: 3074, 1: 3074, 2: 3074, 3: 3074 },
  medium: { 0: 447, 1: 3841, 2: 438, 3: 2281 },
  low: { 0: 2048, 1: 2048, 2: 519 },
  rig: { 0: 31760 },
};
const SLOTS: Record<RingRack, number> = { high: 6, medium: 5, low: 5, rig: 3 };

function sector(angle: number, inner: number, outer: number, width: number): string {
  const a = ringPoint(angle - width / 2, outer);
  const b = ringPoint(angle + width / 2, outer);
  const c = ringPoint(angle + width / 2, inner);
  const d = ringPoint(angle - width / 2, inner);
  const f = (p: { x: number; y: number }) => `${(C + p.x).toFixed(1)} ${(C + p.y).toFixed(1)}`;
  return `M${f(a)}A${outer} ${outer} 0 0 1 ${f(b)}L${f(c)}A${inner} ${inner} 0 0 0 ${f(d)}Z`;
}

function Glyph({ rack, x, y, angle }: { rack: RingRack; x: number; y: number; angle: number }) {
  const body: Record<RingRack, ReactNode> = {
    high: (
      <>
        <circle r="7" fill="none" />
        <path d="M0 -12V-4M0 4V12M-12 0H-4M4 0H12" />
        <circle r="1.6" fill="currentColor" stroke="none" />
      </>
    ),
    medium: <path d="M3 -12L-7 2H-1L-3 12L7 -2H1Z" />,
    low: <path d="M-9 -8L0 -3L9 -8M-9 0L0 5L9 0M-9 8L0 13L9 8" transform="translate(0 -2)" />,
    rig: <path d="M0 -10L8.7 -5V5L0 10L-8.7 5V-5ZM0 -3.5V3.5" />,
  };
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${-angle * 0 + 0})`}
      className="text-text-dim"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.75"
    >
      {body[rack]}
    </g>
  );
}

const RADIAL = [
  { label: 'Show info', d: 'M0 -9V-2M0 3V9' },
  { label: 'Overload', d: 'M0 -10C6 -3 6 3 0 10C-6 3 -6 -3 0 -10Z' },
  { label: 'Online / Offline', d: 'M0 -10V0M-7 -6A9 9 0 1 0 7 -6' },
  { label: 'Load charge', d: 'M-9 0H9M0 -9V9' },
  { label: 'Unfit', d: 'M-8 -8L8 8M8 -8L-8 8' },
];

function Radial({
  angle,
  x,
  y,
  hoveredIndex,
}: {
  angle: number;
  x: number;
  y: number;
  hoveredIndex: number;
}) {
  const inward = angle + 180;
  const spread = 30;
  return (
    <g>
      <circle cx={x} cy={y} r="88" className="fill-none stroke-accent/30" strokeDasharray="2 5" />
      {RADIAL.map((item, i) => {
        const a = inward + (i - (RADIAL.length - 1) / 2) * spread;
        const p = ringPoint(a, 88);
        const hot = i === hoveredIndex;
        return (
          <g key={item.label} transform={`translate(${x + p.x} ${y + p.y})`}>
            <circle
              r="19"
              className={hot ? 'fill-accent/25 stroke-accent' : 'fill-panel stroke-line-bright'}
              strokeWidth="1.5"
            />
            <path
              d={item.d}
              fill="none"
              strokeWidth="1.8"
              strokeLinecap="round"
              className={hot ? 'stroke-accent' : 'stroke-text'}
            />
          </g>
        );
      })}
      <g transform={`translate(${x + ringPoint(inward, 128).x} ${y + ringPoint(inward, 128).y})`}>
        <rect
          x="-52"
          y="-11"
          width="104"
          height="22"
          rx="2"
          className="fill-panel stroke-line-bright"
        />
        <text y="4" textAnchor="middle" className="fill-text text-[11px]">
          {RADIAL[hoveredIndex]?.label}
        </text>
      </g>
    </g>
  );
}

function ProposedRing({
  hover,
  radial,
  compact = false,
}: {
  hover?: [RingRack, number];
  radial?: [RingRack, number, number];
  compact?: boolean;
}) {
  const mid = (RING_INNER_RADIUS + RING_OUTER_RADIUS) / 2;
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  return (
    <svg viewBox={`0 0 ${RING_VIEW} ${RING_VIEW}`} className="mx-auto w-full max-w-[40rem]">
      <defs>
        <radialGradient id="disc" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#3f7fae" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="#1b3a58" />
          <stop offset="1" stopColor="#0b1626" />
        </radialGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx={C} cy={C} r={RING_INNER_RADIUS - 4} fill="url(#disc)" />
      <text x={C} y={C + 4} textAnchor="middle" className="fill-text-dim text-[13px]">
        3D hull hologram (unchanged)
      </text>
      <circle
        cx={C}
        cy={C}
        r={RING_OUTER_RADIUS + 8}
        className="fill-none stroke-line"
        strokeWidth="1"
      />
      <circle
        cx={C}
        cy={C}
        r={RING_OUTER_RADIUS + 14}
        className="fill-none stroke-line/50"
        strokeWidth="6"
        strokeDasharray="1.2 9"
      />
      <circle
        cx={C}
        cy={C}
        r={RING_INNER_RADIUS - 8}
        className="fill-none stroke-line-bright"
        strokeWidth="1"
      />
      {ticks.map((a) => {
        const p = ringPoint(a, RING_INNER_RADIUS - 14);
        const q = ringPoint(a, RING_INNER_RADIUS - (a % 15 === 0 ? 24 : 19));
        return (
          <line
            key={a}
            x1={C + p.x}
            y1={C + p.y}
            x2={C + q.x}
            y2={C + q.y}
            className="stroke-line"
            strokeWidth="1"
          />
        );
      })}
      {RING_RACKS.map((rack) =>
        Array.from({ length: SLOTS[rack] }, (_, index) => {
          const angle = ringSlotAngle(rack, index);
          const typeId = FIT[rack]?.[index];
          const isHover = hover?.[0] === rack && hover[1] === index;
          const isOpen = radial?.[0] === rack && radial[1] === index;
          const lit = isHover || isOpen;
          const p = ringPoint(angle, mid);
          return (
            <g key={`${rack}-${index}`} filter={lit ? 'url(#glow)' : undefined}>
              <path
                d={sector(angle, RING_INNER_RADIUS, RING_OUTER_RADIUS, WEDGE_DEG)}
                className={
                  lit
                    ? 'fill-accent/20 stroke-accent'
                    : typeId
                      ? 'fill-panel-2 stroke-line-bright'
                      : 'fill-bg/60 stroke-line'
                }
                strokeWidth={lit ? 2 : 1}
                strokeDasharray={typeId || lit ? undefined : '3 3'}
              />
              {typeId ? (
                <image
                  href={ICON(typeId)}
                  x={C + p.x - 21}
                  y={C + p.y - 21}
                  width="42"
                  height="42"
                  clipPath="inset(0)"
                />
              ) : (
                <Glyph rack={rack} x={C + p.x} y={C + p.y} angle={angle} />
              )}
              {typeId && !compact && (
                <circle
                  cx={C + ringPoint(angle, RING_OUTER_RADIUS - 5).x}
                  cy={C + ringPoint(angle, RING_OUTER_RADIUS - 5).y}
                  r="2.6"
                  className={index % 3 === 0 ? 'fill-success' : 'fill-accent'}
                />
              )}
            </g>
          );
        })
      )}
      {hover && (
        <g
          transform={`translate(${C + ringPoint(ringSlotAngle(hover[0], hover[1]), 150).x} ${C + ringPoint(ringSlotAngle(hover[0], hover[1]), 150).y})`}
        >
          <rect
            x="-78"
            y="-22"
            width="156"
            height="44"
            rx="3"
            className="fill-panel stroke-line-bright"
          />
          <text y="-4" textAnchor="middle" className="fill-text text-[12px]">
            {FIT[hover[0]]?.[hover[1]] ? 'Warp Scrambler II' : `Empty ${hover[0]} slot`}
          </text>
          <text y="12" textAnchor="middle" className="fill-text-dim text-[10px]">
            {FIT[hover[0]]?.[hover[1]]
              ? 'Active · click to cycle · right-click'
              : 'Drag a module here or click to browse'}
          </text>
        </g>
      )}
      {radial && (
        <Radial
          angle={ringSlotAngle(radial[0], radial[1])}
          x={C + ringPoint(ringSlotAngle(radial[0], radial[1]), mid).x}
          y={C + ringPoint(ringSlotAngle(radial[0], radial[1]), mid).y}
          hoveredIndex={radial[2]}
        />
      )}
    </svg>
  );
}

function SlotKey() {
  const rows: [RingRack, string][] = [
    ['high', 'High slot: reticle'],
    ['medium', 'Mid slot: bolt'],
    ['low', 'Low slot: plating'],
    ['rig', 'Rig slot: hexagon'],
  ];
  return (
    <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-text-dim">
      {rows.map(([rack, label]) => (
        <li key={rack} className="flex items-center gap-2">
          <svg
            viewBox="-16 -16 32 32"
            className="h-7 w-7 rounded-xs border border-dashed border-line"
          >
            <Glyph rack={rack} x={0} y={0} angle={0} />
          </svg>
          {label}
        </li>
      ))}
    </ul>
  );
}

function Board({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-page space-y-4 p-4">
      <NewComponent name="FittingRing in-game style">
        <p className="mb-3 text-sm text-text-dim">
          Slots become wedges that follow the band, like the game's ring. Empty slots carry a glyph
          for the rack they take. Hover lights the wedge and names the module. A click opens a
          radial menu around the wedge. Sample fit, hull hologram not drawn.
        </p>
        {children}
      </NewComponent>
    </div>
  );
}

const meta = {
  title: 'mockups/FittingRingInGame',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Proposed: Story = {
  render: () => (
    <Board>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="At rest">
          <ProposedRing />
          <SlotKey />
        </Panel>
        <Panel title="Hover a fitted slot">
          <ProposedRing hover={['medium', 0]} />
        </Panel>
        <Panel title="Hover an empty slot">
          <ProposedRing hover={['low', 3]} />
        </Panel>
        <Panel title="Click opens the radial menu">
          <ProposedRing radial={['high', 1, 2]} />
        </Panel>
      </div>
    </Board>
  ),
};

export const ProposedPhone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
  render: () => (
    <Board>
      <div className="space-y-4">
        <ProposedRing compact />
        <ProposedRing compact radial={['medium', 1, 1]} />
      </div>
    </Board>
  ),
};
