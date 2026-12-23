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
    <dl className="grid grid-cols-[fit-content(9rem)_1fr] gap-x-4 gap-y-1.5 text-xs">
      {facts.map((fact) => (
        <div key={fact.key} className="contents">
          <dt className="text-text-dim">{fact.label}</dt>
          <dd className="min-w-0">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface Figure {
  key: string;
  label: string;
  value: ReactNode;
  good?: boolean;
}

export function Figures({ figures }: { figures: readonly Figure[] }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1">
      {figures.map((figure) => (
        <div key={figure.key} className="flex flex-col-reverse">
          <dt className="text-xs text-text-dim">{figure.label}</dt>
          <dd
            className={cx(
              'text-lg leading-tight font-semibold tabular-nums',
              figure.good && 'text-success'
            )}
          >
            {figure.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function DetailColumns({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-x-8 gap-y-4 pt-2">
      {children}
    </div>
  );
}

export function DetailColumn({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h4 className="mb-1.5 border-b border-line pb-1.5 text-sm font-semibold">{heading}</h4>
      {children}
    </section>
  );
}

export function DetailItem({
  icon,
  text,
  detail,
  figure,
}: {
  icon?: ReactNode;
  text: ReactNode;
  detail?: ReactNode;
  figure?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-2 py-1">
      {icon && (
        <span className="flex size-5 shrink-0 items-center justify-center text-text-dim">
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1 text-sm leading-5">
        <div className="flex items-start justify-between gap-2">
          <span className="min-w-0">{text}</span>
          {figure && (
            <span className="shrink-0 text-right text-xs leading-5 tabular-nums">{figure}</span>
          )}
        </div>
        {detail && <div className="text-xs leading-4 text-text-dim">{detail}</div>}
      </div>
    </li>
  );
}
