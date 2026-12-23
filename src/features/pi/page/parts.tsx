import type { ReactNode } from 'react';
import { Caret } from '@/components/ui/Disclosure';
import { Pill } from '@/components/ui/Pill';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';

export function Headline({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-1">
      <div className="min-w-0">{children}</div>
      {aside}
    </div>
  );
}

export function HeadlineTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-lg font-semibold">{children}</h2>;
}

export function Tier({ tier }: { tier: number }) {
  return <Pill>{`P${tier}`}</Pill>;
}

export function OpenRow({
  id,
  open,
  onToggle,
  children,
  detail,
  className,
}: {
  id?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  detail: ReactNode;
  className?: string;
}) {
  return (
    <div id={id} className="border-t border-line first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={cx(
          'flex w-full items-center gap-3 px-3 text-left',
          rowInteractiveClassName,
          focusRingInsetClassName,
          className
        )}
      >
        {children}
        <Caret expanded={open} />
      </button>
      {open && <div className="bg-panel-2/50 px-3 pt-1 pb-3 md:pl-16">{detail}</div>}
    </div>
  );
}

export interface Fact {
  key: string;
  label: ReactNode;
  value: ReactNode;
}

export function Facts({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[8rem_1fr]">
      {facts.map((fact) => (
        <div key={fact.key} className="contents">
          <dt className="text-text-dim">{fact.label}</dt>
          <dd className="max-sm:mb-1">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
