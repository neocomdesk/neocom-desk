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
  RING_POSITIONS,
  type RingRack,
} from '@/engine/fittings/ringLayout';
import { NewComponent } from './NewComponent';

const C = RING_VIEW / 2;
const WEDGE_DEG = 10.2;
const ICON = (id: number) => `https://images.evetech.net/types/${id}/icon?size=64`;

type Fit = Partial<Record<RingRack, Record<number, number>>>;
const FIT: Fit = {
  high: { 0: 3074 },
  medium: { 0: 3841, 1: 3841, 2: 3841 },
  low: { 0: 2048, 1: 2048 },
  rig: {},
};
type State = 'online' | 'active' | 'offline' | 'overload';
const STATE: Partial<Record<string, State>> = {
  'medium-0': 'active',
  'medium-1': 'offline',
  'medium-2': 'overload',
};
const STATE_WEDGE: Record<State, string> = {
  online: 'fill-panel-2 stroke-line-bright',
  active: 'fill-success/25 stroke-success',
  offline: 'fill-panel-2 stroke-line-bright',
  overload: 'fill-danger/25 stroke-danger',
};
const SLOTS: Record<RingRack, number> = { high: 2, medium: 3, low: 4, rig: 3 };

function GaugeTicks({
  from,
  to,
  fill,
  tone,
}: {
  from: number;
  to: number;
  fill: number;
  tone: 'danger' | 'accent' | 'plain';
}) {
  const n = Math.round(Math.abs(to - from) / 1.5);
  return (
    <g>
      {Array.from({ length: n + 1 }, (_, i) => {
        const a = from + ((to - from) * i) / n;
        const major = i % 5 === 0;
        const p = ringPoint(a, RING_OUTER_RADIUS + 10);
        const q = ringPoint(a, RING_OUTER_RADIUS + (major ? 26 : 20));
        const on = i / n <= fill;
        const cls = !on
          ? 'stroke-line-bright'
          : tone === 'danger'
            ? i / n > 0.55
              ? 'stroke-danger'
              : 'stroke-accent'
            : tone === 'accent'
              ? 'stroke-accent'
              : 'stroke-text-dim';
        return (
          <line
            key={i}
            x1={C + p.x}
            y1={C + p.y}
            x2={C + q.x}
            y2={C + q.y}
            className={cls}
            strokeWidth={major ? 2 : 1.3}
          />
        );
      })}
    </g>
  );
}

function sectorAt(
  cx: number,
  cy: number,
  angle: number,
  inner: number,
  outer: number,
  width: number
): string {
  const pt = (deg: number, r: number) => {
    const q = ringPoint(deg, r);
    return `${(cx + q.x).toFixed(1)} ${(cy + q.y).toFixed(1)}`;
  };
  const lo = angle - width / 2;
  const hi = angle + width / 2;
  return `M${pt(lo, outer)}A${outer} ${outer} 0 0 1 ${pt(hi, outer)}L${pt(hi, inner)}A${inner} ${inner} 0 0 0 ${pt(lo, inner)}Z`;
}

function sector(angle: number, inner: number, outer: number, width: number): string {
  return sectorAt(C, C, angle, inner, outer, width);
}

function Glyph({ rack, x, y }: { rack: RingRack; x: number; y: number }) {
  const body: Record<RingRack, ReactNode> = {
    high: <path d="M0 0V-9M0 0L7.8 4.5M0 0L-7.8 4.5" />,
    medium: <path d="M-5 7L5 -7" />,
    low: <path d="M0 -7V7" />,
    rig: (
      <>
        <circle r="8" strokeDasharray="4 3.5" />
      </>
    ),
  };
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="text-text-dim"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      opacity="0.7"
    >
      {body[rack]}
    </g>
  );
}

const RADIAL: { label: string; centre: number; icon: ReactNode }[] = [
  { label: 'Unfit Modules', centre: -60, icon: <path d="M-7 0H5M1 -5L6 0L1 5M-8 -7V7" /> },
  {
    label: 'Online All',
    centre: 0,
    icon: (
      <>
        <circle r="8" />
        <path d="M-4 0L-1 3L4 -3" />
      </>
    ),
  },
  {
    label: 'Overload All',
    centre: 60,
    icon: <path d="M-7 -4Q-3 -8 0 -4T7 -4M-7 1Q-3 -3 0 1T7 1M-7 6Q-3 2 0 6T7 6" />,
  },
  {
    label: 'Offline All',
    centre: 120,
    icon: (
      <>
        <circle r="8" />
        <circle r="2.5" />
      </>
    ),
  },
  {
    label: 'Load Charges',
    centre: 180,
    icon: <path d="M7 0H-5M-1 -5L-6 0L-1 5M8 -7V7M-9 -7V-3" />,
  },
  {
    label: 'Show Info',
    centre: 240,
    icon: (
      <>
        <circle r="8" />
        <path d="M0 -4V-3M0 -1V4" />
      </>
    ),
  },
];

function RadialMenu({ x, y, hot }: { x: number; y: number; hot: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="104" className="fill-bg/50" />
      {RADIAL.map((item, i) => {
        const on = i === hot;
        const p = ringPoint(item.centre, 66);
        return (
          <g key={item.label}>
            <path
              d={sectorAt(x, y, item.centre, 44, 94, 54)}
              className={on ? 'fill-accent stroke-accent-dim' : 'fill-accent-dim/70 stroke-bg'}
              strokeWidth="2"
            />
            <g
              transform={`translate(${x + p.x} ${y + p.y})`}
              fill="none"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={on ? 'stroke-bg' : 'stroke-text'}
            >
              {item.icon}
            </g>
          </g>
        );
      })}
      <text x={x} y={y + 5} textAnchor="middle" className="fill-text text-[13px] font-semibold">
        {RADIAL[hot].label}
      </text>
      <text x={x} y={y + 20} textAnchor="middle" className="fill-text-dim text-[10px]">
        Mid slots
      </text>
    </g>
  );
}

const HOVER_LINES: Record<string, string[]> = {
  high: [
    'Optimal range within 15 km',
    'Falloff range within 15 km',
    'Damage Per Second 0.0',
    'Turret Tracking: 512.50',
  ],
  medium: ['Warp Scrambler II', 'Range 9 km', 'Warp Disruption Strength 2'],
  low: ['Damage Control II', 'Resist bonus all layers'],
  rig: ['Medium Core Defense Field Extender I'],
};

function ProposedRing({
  hover,
  radial,
  compact = false,
}: {
  hover?: [RingRack, number];
  radial?: { rack: RingRack; hot: number };
  compact?: boolean;
}) {
  const mid = (RING_INNER_RADIUS + RING_OUTER_RADIUS) / 2;
  const rackName: Record<RingRack, string> = {
    high: 'High',
    medium: 'Mid',
    low: 'Low',
    rig: 'Rig',
  };
  return (
    <svg viewBox={`-80 0 ${RING_VIEW + 200} ${RING_VIEW}`} className="mx-auto w-full max-w-[40rem]">
      <defs>
        <radialGradient id="disc" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#3f7fae" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="#1b3a58" />
          <stop offset="1" stopColor="#0b1626" />
        </radialGradient>
      </defs>
      <clipPath id="discClip">
        <circle cx={C} cy={C} r={RING_INNER_RADIUS - 4} />
      </clipPath>
      <circle cx={C} cy={C} r={RING_INNER_RADIUS - 4} fill="url(#disc)" />
      <g clipPath="url(#discClip)" className="stroke-accent/40" strokeWidth="1.5">
        {[-3, -2, -1, 0, 1, 2, 3].map((k) => (
          <g key={k}>
            <line x1={C - 300} y1={C + k * 90 + 60} x2={C + 300} y2={C + k * 90 - 60} />
            <line x1={C + k * 110 - 80} y1={C - 300} x2={C + k * 110 + 80} y2={C + 300} />
          </g>
        ))}
      </g>
      <g clipPath="url(#discClip)">
        <image
          href="https://images.evetech.net/types/587/render?size=512"
          x={C - 200}
          y={C - 210}
          width="400"
          height="400"
          opacity="0.85"
        />
      </g>
      <circle
        cx={C}
        cy={C}
        r={(RING_INNER_RADIUS + RING_OUTER_RADIUS) / 2}
        fill="none"
        stroke="#060b13"
        strokeWidth={RING_OUTER_RADIUS - RING_INNER_RADIUS + 26}
      />
      <text x={C} y={C + 4} textAnchor="middle" className="fill-text-dim text-[13px]"></text>
      <circle cx={C} cy={C} r={RING_OUTER_RADIUS + 6} className="fill-none stroke-line" />
      <circle
        cx={C}
        cy={C}
        r={RING_OUTER_RADIUS + 10}
        className="fill-none stroke-line/50"
        strokeWidth="1"
      />
      <GaugeTicks from={232} to={308} fill={0.5} tone="plain" />
      <GaugeTicks from={52} to={118} fill={0.6} tone="accent" />
      <GaugeTicks from={122} to={172} fill={0.84} tone="danger" />
      <g className="fill-text-dim text-[11px]">
        <text x="-76" y={C - 4}>
          Calibration
        </text>
        <text x="-76" y={C + 10}>
          0 / 400
        </text>
        <text x={C + 330} y={C - 210}>
          Power Grid 41.8 / 68.8
        </text>
        <text x={C + 250} y={C + 262}>
          CPU 183.8 / 217.5
        </text>
      </g>
      <g>
        <image
          href="/images/fitting/hardpoint-turret.png"
          x={C - 150}
          y={C - 308}
          width="18"
          height="18"
        />
        {[0, 1, 2, 3].map((k) => {
          const q = ringPoint(-24 + k * 3.2, RING_OUTER_RADIUS + 16);
          return (
            <rect
              key={k}
              x={C + q.x - 6}
              y={C + q.y - 2}
              width="12"
              height="4"
              rx="1"
              className={k < 1 ? 'fill-accent' : 'fill-line-bright'}
              transform={`rotate(${-24 + k * 3.2} ${C + q.x} ${C + q.y})`}
            />
          );
        })}
        <image
          href="/images/fitting/hardpoint-launcher.png"
          x={C + 124}
          y={C - 292}
          width="18"
          height="18"
        />
      </g>
      {RING_RACKS.map((rack) =>
        Array.from({ length: RING_POSITIONS[rack] }, (_, index) => {
          const angle = ringSlotAngle(rack, index);
          const exists = index < SLOTS[rack];
          const typeId = FIT[rack]?.[index];
          const lit = hover?.[0] === rack && hover[1] === index;
          const p = ringPoint(angle, mid);
          return (
            <g key={`${rack}-${index}`}>
              <path
                d={sector(angle, RING_INNER_RADIUS, RING_OUTER_RADIUS, WEDGE_DEG)}
                className={
                  !exists
                    ? 'fill-bg stroke-line/40'
                    : lit
                      ? 'fill-accent/20 stroke-accent'
                      : typeId
                        ? STATE_WEDGE[STATE[`${rack}-${index}`] ?? 'online']
                        : 'fill-bg/60 stroke-line'
                }
                strokeWidth={lit ? 2 : 1}
              />
              {exists && typeId && (
                <image
                  href={ICON(typeId)}
                  x={C + p.x - 21}
                  y={C + p.y - 21}
                  width="42"
                  height="42"
                  opacity={STATE[`${rack}-${index}`] === 'offline' ? 0.3 : 1}
                />
              )}
              {exists && !typeId && <Glyph rack={rack} x={C + p.x} y={C + p.y} />}
              {lit && typeId && (
                <g>
                  {[0, 1, 2].map((k) => {
                    const q = ringPoint(angle + (k - 1) * 3.6, RING_INNER_RADIUS - 4);
                    return (
                      <g key={k} transform={`translate(${C + q.x} ${C + q.y})`}>
                        <circle r="6.5" className="fill-bg stroke-text-dim" strokeWidth="1" />
                        <g
                          fill="none"
                          strokeWidth="1.3"
                          strokeLinecap="round"
                          className="stroke-text"
                        >
                          {k === 0 && <path d="M0 -3V-2M0 0V3" />}
                          {k === 1 && <path d="M0 -3.5V0M-2.8 -2A3.8 3.8 0 1 0 2.8 -2" />}
                          {k === 2 && <path d="M-3 0H3M0 -3V3" />}
                        </g>
                      </g>
                    );
                  })}
                </g>
              )}
            </g>
          );
        })
      )}
      {!compact &&
        RING_RACKS.map((rack) => {
          const angle = ringSlotAngle(rack, 0) - 7.5;
          const p = ringPoint(angle, RING_OUTER_RADIUS + 2);
          return (
            <g key={`btn-${rack}`}>
              <circle
                cx={C + p.x}
                cy={C + p.y}
                r="7"
                className={
                  radial?.rack === rack ? 'fill-accent/30 stroke-accent' : 'fill-bg stroke-text-dim'
                }
                strokeWidth="1.6"
              />
              <circle cx={C + p.x} cy={C + p.y} r="2" className="fill-text-dim" />
            </g>
          );
        })}
      {hover && (
        <g transform={`translate(${C - 215} ${C - 150})`}>
          <rect width="330" height="150" rx="3" className="fill-panel stroke-line-bright" />
          <text x="16" y="26" className="fill-text text-[14px] font-semibold">
            {FIT[hover[0]]?.[hover[1]] ? '250mm Railgun II' : `Empty ${rackName[hover[0]]} slot`}
          </text>
          <rect
            x="284"
            y="10"
            width="34"
            height="22"
            rx="2"
            className="fill-bg stroke-line-bright"
          />
          <text x="301" y="26" textAnchor="middle" className="fill-text-dim text-[12px]">
            F{hover[1] + 1}
          </text>
          {(FIT[hover[0]]?.[hover[1]]
            ? HOVER_LINES[hover[0]]
            : ['Click to browse modules', 'Or drag one here']
          ).map((line, i) => (
            <text key={line} x="16" y={52 + i * 20} className="fill-text-dim text-[12px]">
              {line}
            </text>
          ))}
          <text x="16" y="138" className="fill-text text-[13px] font-semibold">
            {FIT[hover[0]]?.[hover[1]] ? 'Online Module' : 'Add Module'}
          </text>
        </g>
      )}
      {radial && (
        <g>
          <RadialMenu x={C + 170} y={C - 30} hot={radial.hot} />
          <g transform={`translate(${C + 40} ${C + 150})`}>
            <rect
              x="-120"
              y="-14"
              width="240"
              height="26"
              rx="2"
              className="fill-panel stroke-line-bright"
            />
            <text textAnchor="middle" y="4" className="fill-text text-[12px]">
              Open Radial Menu for {rackName[radial.rack]} Slots
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}

function StateKey() {
  const rows: [State, string][] = [
    ['online', 'Online: full-colour icon, plain outline'],
    ['active', 'Active: green outline and tint'],
    ['overload', 'Overheated: red outline and tint'],
    ['offline', 'Offline: dimmed, see-through icon'],
  ];
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {rows.map(([state, label]) => (
        <li key={state} className="flex items-center gap-3 text-sm text-text-dim">
          <svg viewBox="-30 -30 60 60" className="h-14 w-14 shrink-0">
            <path
              d={sectorAt(0, 0, 0, 0, 56, 0).replace(/.*/, 'M-24 -24H24V24H-24Z')}
              className={STATE_WEDGE[state]}
              strokeWidth="1.5"
            />
            <image
              href={ICON(3841)}
              x="-19"
              y="-19"
              width="38"
              height="38"
              opacity={state === 'offline' ? 0.35 : 1}
              style={state === 'offline' ? { filter: 'grayscale(1)' } : undefined}
            />
          </svg>
          {label}
        </li>
      ))}
    </ul>
  );
}

function SlotKey() {
  const rows: [RingRack, string][] = [
    ['high', 'High slot: three arms'],
    ['medium', 'Mid slot: slanted tick'],
    ['low', 'Low slot: upright tick'],
    ['rig', 'Rig slot: dashed circle'],
  ];
  return (
    <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-text-dim">
      {rows.map(([rack, label]) => (
        <li key={rack} className="flex items-center gap-2">
          <svg
            viewBox="-16 -16 32 32"
            className="h-7 w-7 rounded-xs border border-dashed border-line"
          >
            <Glyph rack={rack} x={0} y={0} />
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
          Slots are wedges on the band. Empty slots carry a faint glyph for their rack and slots the
          hull lacks are blank. Hover a fitted slot for info and power buttons plus a stats card; a
          click still cycles its state. A small ring at the start of each rack opens a radial menu
          for the whole rack. Sample fit; a still hull render stands in for the hologram.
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
        <Panel title="Hover a fitted slot: info, power, stats card">
          <ProposedRing hover={['high', 0]} />
        </Panel>
        <div className="md:col-span-2">
          <Panel title="Module states (mid rack above shows active, offline, overheated)">
            <StateKey />
          </Panel>
        </div>
        <Panel title="Hover an empty slot">
          <ProposedRing hover={['low', 3]} />
        </Panel>
        <Panel title="Rack button opens the radial menu">
          <ProposedRing radial={{ rack: 'medium', hot: 3 }} />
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
        <ProposedRing compact radial={{ rack: 'medium', hot: 1 }} />
      </div>
    </Board>
  ),
};
