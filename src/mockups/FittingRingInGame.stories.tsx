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

const RADIAL = ['Online', 'Overload', 'Offline', 'Unfit Modules', 'Load Charges', 'Show Info'];

function RadialMenu({ x, y, hot }: { x: number; y: number; hot: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="104" className="fill-bg/50" />
      {RADIAL.map((label, i) => {
        const centre = -150 + i * 60;
        const on = i === hot;
        const p = ringPoint(centre, 64);
        return (
          <g key={label}>
            <path
              d={sectorAt(x, y, centre, 38, 92, 56)}
              className={on ? 'fill-accent stroke-accent-dim' : 'fill-accent-dim/70 stroke-bg'}
              strokeWidth="2"
            />
            <circle
              cx={x + p.x}
              cy={y + p.y}
              r="9"
              fill="none"
              strokeWidth="1.8"
              className="stroke-text"
            />
            {i % 2 === 0 && (
              <path
                d={`M${x + p.x - 3} ${y + p.y}H${x + p.x + 3}`}
                strokeWidth="1.8"
                className="stroke-text"
              />
            )}
          </g>
        );
      })}
      <text x={x} y={y + 5} textAnchor="middle" className="fill-text text-[14px] font-semibold">
        {RADIAL[hot]}
      </text>
      <text x={x} y={y + 22} textAnchor="middle" className="fill-text-dim text-[10px]">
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
      <circle cx={C} cy={C} r={RING_INNER_RADIUS - 4} fill="url(#disc)" />
      <text x={C} y={C + 4} textAnchor="middle" className="fill-text-dim text-[13px]">
        3D hull hologram (unchanged)
      </text>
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
        <text x={C - 330} y={C + 4} textAnchor="end">
          Calibration 0 / 400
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
                />
              )}
              {exists && !typeId && <Glyph rack={rack} x={C + p.x} y={C + p.y} />}
              {lit && (
                <g className="text-text" fill="none" stroke="currentColor" strokeWidth="1.5">
                  {[0, 1, 2].map((k) => {
                    const q = ringPoint(angle + (k - 1) * 3.2, RING_INNER_RADIUS - 2);
                    return <circle key={k} cx={C + q.x} cy={C + q.y} r="5.5" className="fill-bg" />;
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
        <g transform={`translate(${C - 190} ${C - 150})`}>
          <rect width="380" height="150" rx="3" className="fill-panel stroke-line-bright" />
          <text x="16" y="26" className="fill-text text-[14px] font-semibold">
            {FIT[hover[0]]?.[hover[1]] ? '250mm Railgun II' : `Empty ${rackName[hover[0]]} slot`}
          </text>
          <rect
            x="332"
            y="10"
            width="34"
            height="22"
            rx="2"
            className="fill-bg stroke-line-bright"
          />
          <text x="349" y="26" textAnchor="middle" className="fill-text-dim text-[12px]">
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
          for the whole rack. Sample fit, hull hologram not drawn.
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
          <ProposedRing hover={['high', 1]} />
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
