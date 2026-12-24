import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EmptyState, FilterChip, Modal, SearchInput, TypeIcon } from '@/components/ui';
import {
  focusRingInsetClassName,
  inlineLinkClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { FITTINGS_PATH } from '@/features/fittings/fittingRoutes';
import { cx } from '@/lib/cx';
import { rankedSearch } from '@/lib/rankedSearch';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import { FitDetail, type GoalRequest, type PickerPlan } from './FitDetail';
import { loadPickerItems } from './loadPickerItems';
import {
  FIT_SOURCES,
  fitChoice,
  itemChoice,
  searchFits,
  type Choice,
  type FitSource,
  type PickerItem,
} from './pickerChoices';
import { usePickerFits } from './usePickerFits';
import type { PlanEntry } from '@/engine/types';

const MAX_SHIPS = 5;
const MAX_MODULES = 8;

const SOURCE_LABEL: Record<FitSource, string> = {
  saved: 'plans.fromFit.sourceSaved',
  inGame: 'plans.fromFit.sourceInGame',
  community: 'plans.fromFit.sourceCommunity',
  corp: 'plans.fromFit.sourceCorp',
  fleet: 'plans.fromFit.sourceFleet',
};

function ChoiceRow({
  choice,
  selected,
  note,
  tag,
  onSelect,
}: {
  choice: Choice;
  selected: boolean;
  note?: string;
  tag?: string;
  onSelect: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cx(
          'flex w-full items-center gap-2 border-l-2 px-2 py-1.5 text-left text-xs',
          selected ? 'border-l-accent bg-panel-2' : 'border-l-transparent',
          rowInteractiveClassName,
          focusRingInsetClassName
        )}
      >
        <TypeIcon typeId={choice.typeId} size={64} width={32} height={32} />
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate', selected && 'text-accent')}>{choice.name}</span>
          <span className="block truncate text-[0.6875rem] text-text-dim">
            {[choice.sub, note].filter(Boolean).join(' · ')}
          </span>
        </span>
        {tag && <span className="shrink-0 text-[0.6875rem] text-text-dim">{tag}</span>}
      </button>
    </li>
  );
}

interface AddFromModalProps {
  characterId: number;
  plan: PickerPlan;
  onClose: () => void;
  onAdd: (entries: readonly PlanEntry[], goal?: GoalRequest) => void;
}

export function AddFromModal({ characterId, plan, onClose, onAdd }: AddFromModalProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const { fits, loading } = usePickerFits(characterId);
  const catalog = useAsyncLoad(loadPickerItems).data;
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<FitSource | null>(null);
  const [chosen, setChosen] = useState<Choice | null>(null);

  const typeName = catalog?.typeName ?? (() => undefined);
  const found = searchFits(fits, query, source, typeName);
  const itemHits = (kind: PickerItem['kind'], limit: number) =>
    query.trim().length > 1 && catalog && !source
      ? rankedSearch(
          catalog.items.filter((item) => item.kind === kind),
          query,
          { primary: (item) => item.name, limit }
        )
      : [];
  const ships = itemHits('ship', MAX_SHIPS);
  const modules = itemHits('module', MAX_MODULES);
  const sources = FIT_SOURCES.filter((key) => fits.some((fit) => fit.source === key));
  const first = found[0] ? fitChoice(found[0].fit) : null;
  if (!phone && !chosen && !loading && first) setChosen(first);
  const heading = cx(eyebrowClassName, 'px-3 pt-3 pb-1');

  const itemSection = (title: string, items: readonly PickerItem[]) =>
    items.length > 0 && (
      <>
        <h3 className={heading}>{title}</h3>
        <ul>
          {items.map((item) => (
            <ChoiceRow
              key={item.typeId}
              choice={itemChoice(item)}
              selected={chosen?.key === `item-${item.typeId}`}
              onSelect={() => setChosen(itemChoice(item))}
            />
          ))}
        </ul>
      </>
    );

  const list = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-line p-3">
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('plans.fromFit.searchPlaceholder')}
          aria-label={t('plans.fromFit.searchLabel')}
        />
        {sources.length > 1 && (
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label={t('plans.fromFit.sourceLabel')}
          >
            {sources.map((key) => (
              <FilterChip
                key={key}
                label={t(SOURCE_LABEL[key])}
                selected={source === key}
                onToggle={() => setSource(source === key ? null : key)}
              />
            ))}
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        {found.length > 0 && <h3 className={heading}>{t('plans.fromFit.sectionFits')}</h3>}
        <ul>
          {found.map(({ fit, moduleHit }) => (
            <ChoiceRow
              key={fit.key}
              choice={fitChoice(fit)}
              selected={chosen?.key === fit.key}
              note={moduleHit ?? fit.from}
              tag={sources.length > 1 ? t(SOURCE_LABEL[fit.source]) : undefined}
              onSelect={() => setChosen(fitChoice(fit))}
            />
          ))}
        </ul>
        {itemSection(t('plans.fromFit.sectionShips'), ships)}
        {itemSection(t('plans.fromFit.sectionModules'), modules)}
        {found.length + ships.length + modules.length === 0 && loading && (
          <p className="p-3 text-xs text-text-dim">{t('plans.fitGoal.loading')}</p>
        )}
        {found.length + ships.length + modules.length === 0 && !loading && (
          <EmptyState
            title={t(query.trim() ? 'plans.fromFit.noMatches' : 'plans.fitGoal.empty')}
            className="py-4"
            hint={
              <Link to={FITTINGS_PATH} className={inlineLinkClassName} onClick={onClose}>
                {t('plans.fitGoal.openFittings')}
              </Link>
            }
          />
        )}
      </div>
    </div>
  );
  const detail = chosen && (
    <FitDetail
      key={chosen.key}
      plan={plan}
      choice={chosen}
      onAdd={(entries, goal) => {
        onAdd(entries, goal);
        onClose();
      }}
    />
  );

  return (
    <Modal
      open
      onClose={onClose}
      placement="page"
      title={t('plans.fromFit.title')}
      onBack={phone && chosen ? () => setChosen(null) : undefined}
    >
      <div className="-m-3 flex h-[calc(100%+1.5rem)] min-h-0">
        {phone ? (
          (detail ?? list)
        ) : (
          <>
            <div className="flex w-[23rem] shrink-0 border-r border-line">{list}</div>
            {detail}
          </>
        )}
      </div>
    </Modal>
  );
}
