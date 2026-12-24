import { romanLevel } from '@/engine/projection';
import { normalizePlan } from '@/engine/skills/plan';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Caret, LiveStatus, SearchInput } from '@/components/ui';
import { PLAN_HANDLE_ATTR, PLAN_MEMBERS_ATTR } from './focusNeighbour';
import { LevelLegend, LevelPicker } from './LevelPicker';
import { attributePairLabel } from './entryList/rowChrome';
import type { SkillLevels } from './planEditor/useSkillLevels';
import {
  focusRingInsetClassName,
  inlineLinkClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
import { formatCountdown } from '@/lib/duration';
import { cx } from '@/lib/cx';
import type { SkillType } from '@/sde/types';
import type { TrainedSkill } from '@/engine/types';
import { rankedSearch } from '@/lib/rankedSearch';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useItemUnlocks } from '../loadItemUnlocks';
import { SkillRequirementsList } from '../SkillRequirementsList';
import { buildSkillRequirements } from '../skillRequirements';
import type { SkillCatalog } from '../skillMap';
import { entryId } from './reorder';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';

function isVerticallyInViewport(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  return rect.top >= 0 && rect.bottom <= window.innerHeight;
}

function addedRow(entryRowId: string): HTMLElement | null {
  return (
    document.getElementById(`plan-entry-${entryRowId}`) ??
    document.querySelector<HTMLElement>(`li[${PLAN_MEMBERS_ATTR}~="${entryRowId}"]`)
  );
}

const ANNOUNCEMENT_VISIBLE_MS = 5000;

const MAX_RESULTS = 20;
interface SkillPickerProps {
  skills: readonly SkillType[];
  catalog: SkillCatalog;
  trainedSkills: ReadonlyMap<number, TrainedSkill>;
  levels: SkillLevels;
  className?: string;
  controls?: ReactNode;
}

export function SkillPicker({
  skills,
  catalog,
  trainedSkills,
  levels,
  className = '',
  controls,
}: SkillPickerProps) {
  const { t } = useTranslation();
  const reduced = usePrefersReducedMotion();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useDebouncedValue(query);
  const [selected, setSelected] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [announcementVisible, setAnnouncementVisible] = useState(false);
  const [jumpTargetId, setJumpTargetId] = useState<string | null>(null);
  const [pendingJumpElementId, setPendingJumpElementId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const hideAnnouncementTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (hideAnnouncementTimer.current) clearTimeout(hideAnnouncementTimer.current);
    },
    []
  );

  useEffect(() => {
    if (!pendingJumpElementId) return;
    const el = addedRow(pendingJumpElementId);
    if (!el) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setJumpTargetId(isVerticallyInViewport(el) ? null : pendingJumpElementId);
    setPendingJumpElementId(null);
  }, [pendingJumpElementId, levels]);

  const matches = useMemo(
    () =>
      rankedSearch(skills, debouncedQuery, {
        primary: (s) => s.name,
        secondary: [(s) => s.groupName, (s) => s.description],
        limit: skills.length,
      }),
    [skills, debouncedQuery]
  );

  const results = showAll ? matches : matches.slice(0, MAX_RESULTS);

  function search(value: string) {
    setQuery(value);
    setSelected(null);
    setShowAll(false);
  }

  const requirements = useMemo(
    () => (selected === null ? null : buildSkillRequirements(catalog, trainedSkills, selected)),
    [selected, catalog, trainedSkills]
  );
  const itemUnlocks = useItemUnlocks(selected);

  function pick(skillTypeID: number, targetLevel: number, skillName: string) {
    levels.add(skillTypeID, targetLevel);
    setAnnouncement('');
    window.setTimeout(() => {
      setAnnouncement(
        t('plans.addedAnnouncement', {
          skill: skillName,
          level: t('plans.level', { level: romanLevel(targetLevel) }),
        })
      );
      setAnnouncementVisible(true);
      setJumpTargetId(null);
      setPendingJumpElementId(entryId({ skillTypeID, targetLevel }));
      if (hideAnnouncementTimer.current) clearTimeout(hideAnnouncementTimer.current);
      hideAnnouncementTimer.current = setTimeout(() => {
        setAnnouncementVisible(false);
      }, ANNOUNCEMENT_VISIBLE_MS);
    }, 0);
  }

  function prereqCount(skillTypeID: number): number {
    if (!catalog.engineSkills.has(skillTypeID)) return 0;
    const needed = new Set<number>();
    for (const step of normalizePlan(
      [{ skillTypeID, targetLevel: 1 }],
      catalog.engineSkills,
      trainedSkills
    )) {
      if (step.skillTypeID !== skillTypeID && levels.plannedLevel(step.skillTypeID) < step.level) {
        needed.add(step.skillTypeID);
      }
    }
    return needed.size;
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          ref={searchRef}
          inputClassName="lg:scroll-mt-40"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={t('plans.searchPlaceholder')}
          aria-label={t('plans.addSkill')}
          className="min-w-32 flex-1"
        />
        {controls && (
          <div className="flex shrink-0 items-center gap-2 text-xs whitespace-nowrap text-text-dim">
            {controls}
          </div>
        )}
      </div>
      <LiveStatus>
        {debouncedQuery.trim() === ''
          ? null
          : matches.length > 0
            ? t('plans.searchResultCount', { count: matches.length })
            : t('plans.noSkillsMatch', { query: debouncedQuery })}
      </LiveStatus>
      {results.length > 0 ? (
        <div className="@container mt-1 overflow-hidden rounded-xs border border-line-bright bg-panel">
          <div className="flex min-h-12 items-center justify-between gap-2 border-b border-line px-2 py-1.5">
            {!announcementVisible && <LevelLegend />}
            <span
              role="status"
              aria-live="polite"
              data-testid="pick-status"
              className={
                announcementVisible
                  ? 'flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-xs text-text-dim'
                  : 'sr-only'
              }
            >
              {announcement}
              {announcementVisible && jumpTargetId && (
                <button
                  type="button"
                  className={inlineLinkClassName}
                  onClick={() => {
                    const row = addedRow(jumpTargetId);
                    row?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
                    row
                      ?.querySelector<HTMLElement>(`[${PLAN_HANDLE_ATTR}]`)
                      ?.focus({ preventScroll: true });
                  }}
                >
                  {t('plans.jumpToAdded')}
                </button>
              )}
            </span>
            <Button
              size="sm"
              onClick={() => {
                search('');
                setDebouncedQuery('');
                searchRef.current?.focus();
              }}
            >
              {t('plans.searchDone')}
            </Button>
          </div>
          <ul className="max-h-[min(28rem,60dvh)] divide-y divide-line overflow-y-auto">
            {results.map((skill, index) => {
              const expanded = selected === skill.typeID;
              const next = levels.higherLevels(skill.typeID)[0];
              const nextTime =
                next === undefined || index >= MAX_RESULTS
                  ? null
                  : `${romanLevel(next)} +${formatCountdown(levels.addedSeconds(skill.typeID, next))}`;
              const prereqs = prereqCount(skill.typeID);
              const prereqNote = prereqs > 0 && (
                <span className="text-warning">{t('plans.prereqCount', { count: prereqs })}</span>
              );
              return (
                <li key={skill.typeID} className="text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 px-2 py-1 sm:flex-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelected(expanded ? null : skill.typeID)}
                      aria-expanded={expanded}
                      className={cx(
                        'flex min-h-9 min-w-0 flex-1 basis-full items-center gap-3 text-left sm:basis-0',
                        rowInteractiveClassName,
                        focusRingInsetClassName
                      )}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-1.5">
                        <Caret expanded={expanded} />
                        <span className="min-w-0">
                          <span className="block truncate">{skill.name}</span>
                          <span className="flex flex-wrap gap-x-2 text-[0.6875rem] text-text-dim @3xl:hidden">
                            <span className="truncate">{skill.groupName}</span>
                            {prereqNote}
                            {nextTime && <span className="tabular-nums">{nextTime}</span>}
                          </span>
                        </span>
                      </span>
                      <span className="hidden shrink-0 text-right @3xl:block">{prereqNote}</span>
                      <span className="hidden w-36 shrink-0 truncate text-text-dim @3xl:block">
                        {skill.groupName}
                      </span>
                      <span className="hidden w-16 shrink-0 text-[0.6875rem] tracking-widest text-text-dim @3xl:block">
                        {attributePairLabel(skill.primaryAttr, skill.secondaryAttr)}
                      </span>
                      <span className="hidden w-20 shrink-0 text-right text-text-dim tabular-nums @3xl:block">
                        {nextTime}
                      </span>
                    </button>
                    <LevelPicker
                      name={skill.name}
                      trained={levels.trainedLevel(skill.typeID)}
                      training={levels.trainingLevel(skill.typeID)}
                      planned={levels.plannedLevel(skill.typeID)}
                      onPick={(level) => pick(skill.typeID, level, skill.name)}
                    />
                  </div>
                  {expanded && requirements && (
                    <div className="px-2 pb-2">
                      <SkillRequirementsList
                        skillTypeID={skill.typeID}
                        prereqs={requirements.prereqs}
                        unlocks={requirements.unlocks}
                        itemUnlocks={itemUnlocks}
                        trainedLevel={levels.trainedLevel(skill.typeID)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
            {results.length < matches.length && (
              <li>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => setShowAll(true)}
                >
                  {t('plans.showAllResults', { count: matches.length })}
                </Button>
              </li>
            )}
          </ul>
        </div>
      ) : (
        debouncedQuery.trim() !== '' && (
          <p className="mt-1 text-xs text-text-dim">
            {t('plans.noSkillsMatch', { query: debouncedQuery })}
          </p>
        )
      )}
    </div>
  );
}
