import type { ReactNode } from 'react';
import { PhoneUnit } from './OfferDetail';
import { iskPerLpTone } from './offerRowDisplay';
import { useRateEdge } from './useRateEdge';

export function RateFigure({
  figure,
  baseline,
  unit,
  children,
}: {
  figure: number;
  baseline: number | null;
  unit: string | null;
  children: ReactNode;
}) {
  const edge = useRateEdge(figure, baseline);
  const tone = !edge ? iskPerLpTone(figure) : edge.beats ? 'text-text' : 'text-text-dim';
  return (
    <span className="inline-flex flex-col items-end">
      <span className={`font-semibold ${tone}`}>
        {children}
        {unit && <PhoneUnit>{unit}</PhoneUnit>}
      </span>
      {edge && <span className={`text-[0.6875rem] ${edge.tone}`}>{edge.text}</span>}
    </span>
  );
}
