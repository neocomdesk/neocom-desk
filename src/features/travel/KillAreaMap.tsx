import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { securityStatusColor } from '@/engine/securityStatus';
import { bucketOf, SHIP_KILL_BUCKETS } from '@/engine/starMap/countScale';
import { killArea, type KillAreaNode } from '@/engine/starMap/killArea';
import type { StarMapModel } from '@/engine/starMap/model';
import { cx } from '@/lib/cx';
import { isStreamMode } from '@/lib/streamMode';
import { useIsPhone } from '@/lib/useIsPhone';

const DESKTOP = { width: 440, height: 300, pad: 36, gap: 66 };
const COMPACT = { width: 340, height: 250, pad: 34, gap: 58 };
const EDGE = 48;
const DOT = 5;
const BADGE = 12;

function labelAnchor(x: number, width: number) {
  if (x < EDGE) return { x: 6, textAnchor: 'start' } as const;
  if (x > width - EDGE) return { x: width - 6, textAnchor: 'end' } as const;
  return { x, textAnchor: 'middle' } as const;
}

function MapNode({
  node,
  kills,
  counted,
  width,
}: {
  node: KillAreaNode;
  kills: number;
  counted: boolean;
  width: number;
}) {
  const { system, x, y, labelAbove } = node;
  const here = node.jumps === 0;
  const color = kills > 0 ? SHIP_KILL_BUCKETS[bucketOf(kills, SHIP_KILL_BUCKETS)]!.color : null;
  const r = color === null ? DOT : BADGE;
  return (
    <g className={cx(!here && !counted && 'opacity-50')}>
      {here && <circle cx={x} cy={y} r={r + 5} strokeWidth={2} className="fill-none stroke-text" />}
      <circle
        cx={x}
        cy={y}
        r={r}
        strokeWidth={2}
        className={color === null ? 'stroke-panel' : 'fill-panel'}
        style={color === null ? { fill: securityStatusColor(system.security) } : { stroke: color }}
      />
      {color !== null && (
        <text
          x={x}
          y={y}
          dy="0.35em"
          textAnchor="middle"
          fontSize={12}
          className="font-bold tabular-nums"
          style={{ fill: color }}
        >
          {kills}
        </text>
      )}
      <text
        {...labelAnchor(x, width)}
        y={labelAbove ? y - r - (here ? 11 : 7) : y + r + (here ? 19 : 14)}
        strokeWidth={4}
        paintOrder="stroke"
        fontSize={here ? 13 : 11}
        className={cx('stroke-panel-2', here ? 'fill-text font-semibold' : 'fill-text-dim')}
      >
        {system.name}
      </text>
    </g>
  );
}

export function KillAreaMap({
  model,
  systemId,
  countBySystem,
  countedSystems,
}: {
  model: StarMapModel;
  systemId: number;
  countBySystem?: ReadonlyMap<number, number>;
  countedSystems: ReadonlySet<number>;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const frame = phone || isStreamMode() ? COMPACT : DESKTOP;
  const area = useMemo(() => killArea(model, systemId, frame), [model, systemId, frame]);
  if (area === null) return null;
  return (
    <svg
      role="img"
      aria-label={t('travel.killReport.story.map', {
        system: model.byId.get(systemId)!.name,
        count: area.radius,
      })}
      viewBox={`0 0 ${frame.width} ${frame.height}`}
      className="block h-auto w-full rounded-xs border border-line bg-panel-2"
    >
      {area.edges.map(({ a, b }) => (
        <line
          key={`${a.system.id}-${b.system.id}`}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          className="stroke-line-bright"
        />
      ))}
      {[...area.nodes].reverse().map((node) => (
        <MapNode
          key={node.system.id}
          node={node}
          width={frame.width}
          kills={countBySystem?.get(node.system.id) ?? 0}
          counted={countedSystems.has(node.system.id)}
        />
      ))}
    </svg>
  );
}
