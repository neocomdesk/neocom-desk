import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AttributeSection, ItemKind } from '@/engine/market/itemAttributeSections';
import type { DisplayAttribute } from '@/engine/market/itemAttributes';
import { hullOnAir, itemOnAir } from '@/engine/market/itemOnAir';
import { ItemAttributeSections } from './ItemAttributeSections';
import { rowValueText } from './skilledFigures';

function StreamRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-1.5">
      <dt className="text-text-dim">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

const attributeRow = (attribute: DisplayAttribute) => (
  <StreamRow key={attribute.attributeId} label={attribute.name}>
    {rowValueText(attribute)}
  </StreamRow>
);

function HullStreamFacts({ sections }: { sections: readonly AttributeSection[] }) {
  const { t } = useTranslation();
  const { slots, mounts, resists, flight } = hullOnAir(sections);
  return (
    <div className="space-y-6">
      <dl>
        <StreamRow label={t('market.itemDetail.slots')}>
          {slots === 'subsystems'
            ? t('market.itemDetail.fromSubsystems')
            : (['high', 'medium', 'low'] as const)
                .map((rack) => `${t(`fittings.compare.rack.${rack}`)} ${slots[rack]}`)
                .join(' · ')}
        </StreamRow>
        {mounts.map(attributeRow)}
        {flight.map(attributeRow)}
      </dl>
      {resists.length > 0 && (
        <ItemAttributeSections sections={[{ kind: 'resists', layers: resists }]} />
      )}
    </div>
  );
}

export function ItemStreamFacts({
  sections,
  kind,
}: {
  sections: readonly AttributeSection[];
  kind: ItemKind;
}) {
  return kind === 'hull' ? (
    <HullStreamFacts sections={sections} />
  ) : (
    <div className="h-full space-y-6 overflow-hidden">
      <ItemAttributeSections sections={itemOnAir(sections)} />
    </div>
  );
}
