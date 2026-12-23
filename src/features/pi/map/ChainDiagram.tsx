import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { ItemContextMenu } from '@/features/market/ItemContextMenu';
import { cx } from '@/lib/cx';
import { formatList } from '@/lib/listFormat';
import { type PiNames, eitherType, units } from '../piText';
import { MadeMark } from './MadeMark';
import {
  CHAIN_COLUMN_STEP,
  CHAIN_NODE_HEIGHT,
  CHAIN_NODE_WIDTH,
  layoutChain,
  type ChainTreeNode,
} from './mapPageView';
import { tierName } from './mapText';

const NAMED_PLANETS = 2;

const rem = (px: number) => `${px / 16}rem`;

interface ChainProps {
  tree: ChainTreeNode;
  wanted: boolean;
  partial: boolean;
  names: PiNames;
  onSelect: (typeId: number) => void;
}

function NodeNote({
  node,
  wanted,
  partial,
  names,
}: { node: ChainTreeNode } & Pick<ChainProps, 'wanted' | 'partial' | 'names'>) {
  const { t } = useTranslation();
  const { planetIds, stoppedPlanetIds, supply, source } = node;
  if (planetIds.length === 0) {
    return source ? (
      <span
        className={cx(
          'block text-[0.6875rem] font-normal',
          source.missing ? 'text-warning' : 'text-text-dim'
        )}
      >
        {t(source.missing ? 'piMap.page.needs' : 'piMap.page.from', {
          types: eitherType(t, source.types),
        })}
      </span>
    ) : null;
  }
  const planets =
    planetIds.length > NAMED_PLANETS
      ? t('piMap.page.yourPlanets', { count: planetIds.length })
      : formatList(planetIds.map(names.planet));
  const stopped = planetIds.every((id) => stoppedPlanetIds.includes(id));
  const marked = !wanted && node.tier > 0;
  return (
    <span className="block text-[0.6875rem] font-normal text-text-dim tabular-nums">
      <span className={marked ? 'flex items-center gap-1' : undefined}>
        {marked && <MadeMark />}
        <span>
          {stopped ? (
            <Trans
              i18nKey="piMap.page.planetStopped"
              values={{ planets }}
              components={{ stopped: <span className="text-danger" /> }}
            />
          ) : (
            planets
          )}
        </span>
      </span>
      {supply && (
        <span
          className={cx(
            'block',
            Math.round(supply.have) < Math.round(supply.need) && 'text-warning'
          )}
        >
          {t(partial ? 'piMap.page.supplyAtLeast' : 'piMap.page.supply', {
            have: units(supply.have),
            need: units(supply.need),
          })}
        </span>
      )}
    </span>
  );
}

function ChainItem({
  node,
  names,
  onSelect,
  className,
  style,
  children,
}: {
  node: ChainTreeNode;
  names: PiNames;
  onSelect?: (typeId: number) => void;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <ItemContextMenu typeId={node.typeId} itemName={names.type(node.typeId)}>
      {onSelect ? (
        <button
          type="button"
          onClick={() => onSelect(node.typeId)}
          style={style}
          className={cx(className, rowInteractiveClassName, focusRingInsetClassName)}
        >
          {children}
        </button>
      ) : (
        <div style={style} className={className}>
          {children}
        </div>
      )}
    </ItemContextMenu>
  );
}

export function ChainDiagram({ tree, wanted, partial, names, onSelect }: ChainProps) {
  const { t } = useTranslation();
  const { nodes, wires, width, height } = useMemo(() => layoutChain(tree), [tree]);
  return (
    <div data-testid="pi-chain-diagram" className="overflow-x-auto max-xl:hidden">
      <div style={{ width: rem(width) }}>
        <div className="flex pb-2">
          {([0, 1, 2, 3, 4] as const).slice(0, tree.tier + 1).map((tier) => (
            <span
              key={tier}
              className="shrink-0 text-[0.6875rem] text-text-dim"
              style={{ width: rem(CHAIN_COLUMN_STEP) }}
            >
              {tierName(t, tier)}
            </span>
          ))}
        </div>
        <div className="relative" style={{ height: rem(height) }}>
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full"
            viewBox={`0 0 ${width} ${height}`}
          >
            {wires.map(({ from, to }) => {
              const x1 = from.x + CHAIN_NODE_WIDTH;
              const x2 = to.x;
              const y1 = from.y + CHAIN_NODE_HEIGHT / 2;
              const y2 = to.y + CHAIN_NODE_HEIGHT / 2;
              const mid = (x1 + x2) / 2;
              return (
                <path
                  key={`${from.node.key}>${to.node.key}`}
                  d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`}
                  className="fill-none stroke-accent/60"
                  strokeWidth={1.5}
                />
              );
            })}
          </svg>
          {nodes.map(({ node, x, y }) => {
            const root = node.key === tree.key;
            const link = node.tier > 0 && !root;
            return (
              <ChainItem
                key={node.key}
                node={node}
                names={names}
                onSelect={link ? onSelect : undefined}
                className="absolute flex items-center gap-2 bg-panel text-left text-xs"
                style={{
                  left: rem(x),
                  top: rem(y),
                  width: rem(CHAIN_NODE_WIDTH),
                  height: rem(CHAIN_NODE_HEIGHT),
                }}
              >
                <TypeIcon typeId={node.typeId} size={64} width={32} height={32} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className={cx(root && 'font-semibold', link && 'text-accent')}>
                    {names.type(node.typeId)}
                  </span>
                  <NodeNote node={node} wanted={wanted} partial={partial} names={names} />
                </span>
              </ChainItem>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ChainList(props: ChainProps & { root?: boolean }) {
  const { tree, wanted, partial, names, onSelect, root = true } = props;
  return (
    <ul className={root ? '' : 'ml-3 border-l border-line pl-3'}>
      {tree.children.map((node) => (
        <li key={node.key}>
          <ChainItem
            node={node}
            names={names}
            onSelect={node.tier > 0 ? onSelect : undefined}
            className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left text-sm"
          >
            <TypeIcon typeId={node.typeId} size={32} width={24} height={24} />
            <span className="leading-tight">
              <span className={cx(node.tier > 0 && 'text-accent')}>{names.type(node.typeId)}</span>
              <NodeNote node={node} wanted={wanted} partial={partial} names={names} />
            </span>
          </ChainItem>
          {node.children.length > 0 && <ChainList {...props} tree={node} root={false} />}
        </li>
      ))}
    </ul>
  );
}
