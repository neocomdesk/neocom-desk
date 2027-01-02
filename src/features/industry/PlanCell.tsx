import type { ReactNode } from 'react';
import { PricingBar } from './BuildPlanCells';
import { planColumnClassName } from './planColumns';

export function PlanCell({
  column,
  label,
  loading = false,
  className = '',
  children,
}: {
  column: keyof typeof planColumnClassName;
  label: string;
  loading?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`${planColumnClassName[column]} ${className}`}>
      <span className="sr-only">{label}: </span>
      {loading ? <PricingBar /> : children}
    </span>
  );
}
