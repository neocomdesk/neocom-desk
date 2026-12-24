import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { EmpireFaction } from '@/engine/empireFactions';
import { FW_COLORS } from '@/engine/starMap/layerScales';
import { SystemLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import { isStreamMode } from '@/lib/streamMode';

export function Holder({ faction }: { faction: EmpireFaction }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: FW_COLORS[faction] }}
      />
      {t(`travel.starMap.faction.${faction}`)}
    </span>
  );
}

export function SystemName({ id, name, security }: { id: number; name: string; security: number }) {
  return (
    <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
      {isStreamMode() ? name : <SystemLink systemId={id}>{name}</SystemLink>}
      <SecurityStatus security={security} className="text-xs" />
    </span>
  );
}

export function MapKey({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line px-3 py-2 text-xs text-text-dim">
      {children}
    </div>
  );
}

export function TugBar({
  sides,
  className,
}: {
  sides: readonly { color: string; held: number }[];
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        'flex gap-0.5 overflow-hidden rounded-xs',
        sides.every((s) => s.held === 0) && 'bg-panel-2',
        className
      )}
    >
      {sides.map(({ color, held }) => (
        <span key={color} style={{ background: color, flexGrow: held }} />
      ))}
    </span>
  );
}
