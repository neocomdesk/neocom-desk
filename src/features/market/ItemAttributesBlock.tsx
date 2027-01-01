import { useMemo, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { splitKeyFigures, type ItemKind } from '@/engine/market/itemAttributeSections';
import { InfoFold } from '@/features/entities/systemInfo/InfoFold';
import { formatCount } from '@/lib/formatCount';
import { ItemAttributeSections } from './ItemAttributeSections';

export function ItemAttributesBlock({
  sections,
  kind,
  skilledSources,
  renderSkillList,
  foldAll = false,
}: ComponentProps<typeof ItemAttributeSections> & { kind: ItemKind; foldAll?: boolean }) {
  const { t } = useTranslation();
  const { key, rest } = useMemo(
    () => (foldAll ? { key: [], rest: [...sections] } : splitKeyFigures(sections, kind)),
    [sections, kind, foldAll]
  );
  const shared = { skilledSources, renderSkillList };
  if (key.length === 0 && !foldAll) return <ItemAttributeSections sections={rest} {...shared} />;
  const restCount = rest.reduce(
    (count, section) =>
      count + (section.kind === 'group' ? section.group.attributes.length : section.layers.length),
    0
  );
  return (
    <>
      <ItemAttributeSections sections={key} {...shared} />
      {restCount > 0 && (
        <InfoFold title={t('market.itemDetail.moreAttributes')} summary={formatCount(restCount)}>
          <div className="space-y-4">
            <ItemAttributeSections sections={rest} {...shared} />
          </div>
        </InfoFold>
      )}
    </>
  );
}
