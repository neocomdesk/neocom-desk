import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useNavBadges } from './navBadges';
import { Fragment, memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, SegmentedControl } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import {
  claimSessionHint,
  hintSeenCount,
  recordHintSeen,
  useHintCounts,
  useSessionHintShown,
} from '@/lib/hintFlags';
import { MD_UP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import {
  focusRingClassName,
  interactiveClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
import { commandPaletteDisplayKey, isApplePlatform } from '@/lib/shortcuts';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { useCorpViewCapabilities } from '@/features/corp/useCorpViewCapabilities';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useCommandPalette } from '@/features/commandPalette/store';
import { useLockedRoutes } from './useGrantedScopes';
import { lockedTipKey, useVisitorMode, visitorLocked } from './visitorMode';
import {
  isNavPageAvailable,
  NAV_LOCK_PATHS,
  railGroups,
  type NavPage,
  type NavPagePath,
} from './navDestinations';
import { canHide, navPageFor, railSide, sideOf, type RailSide } from './navRail';
import { useHiddenNav } from './navPreferences';
import { NavColorPicker, NavHideToggle, NavItem } from './NavItem';

const APPLE = isApplePlatform();
const RAIL_GROUPS = railGroups();

const GO_TO_HINT = 'goTo';

function useGoToNudge(): boolean {
  const isDesktop = useMediaQuery(MD_UP_QUERY);
  const hydrated = useHintCounts((state) => state.hydrated);
  const seen = useHintCounts((state) => hintSeenCount(state.value, GO_TO_HINT) > 0);
  const paletteOpen = useCommandPalette((state) => state.open);
  const holdsHint = useSessionHintShown(GO_TO_HINT);
  useEffect(() => {
    if (isDesktop && hydrated && !seen) claimSessionHint(GO_TO_HINT);
  }, [isDesktop, hydrated, seen]);
  useEffect(() => {
    if (paletteOpen && holdsHint) recordHintSeen(GO_TO_HINT);
  }, [paletteOpen, holdsHint]);
  return holdsHint && !seen;
}

function GoToButton() {
  const { t } = useTranslation();
  const chord = commandPaletteDisplayKey(APPLE);
  const nudge = useGoToNudge();
  return (
    <button
      type="button"
      onClick={() => useCommandPalette.getState().show()}
      aria-keyshortcuts={APPLE ? 'Meta+K' : 'Control+K'}
      className={cx(
        'mx-2 mt-2 flex min-h-8 items-center gap-2 rounded-xs border border-line-bright bg-panel-2 px-2 text-xs text-text-dim hover:text-text active:bg-panel',
        interactiveClassName,
        focusRingClassName
      )}
    >
      <Icon.GoTo aria-hidden="true" size={Icon.ICON_SIZE.sm} />
      <span>{t('nav.goTo')}</span>
      {nudge && (
        <span className="rounded-xs bg-accent px-1 text-[0.6875rem] font-semibold tracking-widest text-accent-contrast uppercase">
          {t('nav.goToNew')}
        </span>
      )}
      <kbd className="ml-auto rounded-xs border border-line px-1 font-sans text-[0.6875rem]">
        {chord}
      </kbd>
    </button>
  );
}

function NavGroupLabel({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className={`${eyebrowClassName} mt-3 px-2`}>
      {children}
    </p>
  );
}

interface RailPageProps {
  page: NavPage;
  locked: boolean;
  visitor: boolean;
  hidden: boolean;
  editing: boolean;
  badge?: number;
  badgeLabelKey?: string;
  attention?: boolean;
}

const EDIT_BUTTON_SIZE = 'md:size-6!';

const RailPage = memo(function RailPage({
  page,
  locked,
  visitor,
  hidden,
  editing,
  badge,
  badgeLabelKey,
  attention,
}: RailPageProps) {
  const { t } = useTranslation();
  const label = t(page.labelKey);
  return (
    <div className="flex items-center gap-0.5">
      <NavItem
        to={page.path}
        label={label}
        locked={locked}
        lockedTipKey={lockedTipKey(visitor)}
        badge={badge}
        badgeLabelKey={badgeLabelKey}
        attention={attention}
        className={cx('flex-1', editing && 'tracking-wider!', editing && hidden && 'line-through')}
      />
      {editing && <NavColorPicker path={page.path} label={label} className={EDIT_BUTTON_SIZE} />}
      {editing && canHide(page.path) && (
        <NavHideToggle
          path={page.path}
          label={label}
          hidden={hidden}
          className={EDIT_BUTTON_SIZE}
        />
      )}
    </div>
  );
});

export function RailNav() {
  const { pathname } = useLocation();
  return <RailNavBody current={navPageFor(pathname)} pathname={pathname} />;
}

const RailNavBody = memo(function RailNavBody({
  current,
  pathname,
}: {
  current: NavPagePath | null;
  pathname: string;
}) {
  const { t } = useTranslation();
  const locked = useLockedRoutes(NAV_LOCK_PATHS);
  const visitor = useVisitorMode();
  const navBadge = useNavBadges();
  const { state: corpState } = useCorpAccess();
  const capabilities = useCorpViewCapabilities();
  const corporationId = useActiveCorporationId();
  const corpVisible = corpState === 'ready' && corporationId !== null;
  const hiddenList = useHiddenNav((state) => state.value);
  const hidden = useMemo(() => new Set(hiddenList), [hiddenList]);
  const [editing, setEditing] = useState(false);
  const [{ for: sidePath, value: side }, setSide] = useState(() => ({
    for: pathname,
    value: railSide('pilot', current),
  }));
  if (sidePath !== pathname) setSide({ for: pathname, value: railSide(side, current) });
  const focusAfterCommit = useFocusAfterCommit();
  const doneRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const groupId = useId();
  const railPages = (groupPages: readonly NavPage[]) =>
    groupPages.filter(
      (page) =>
        isNavPageAvailable(page, corpVisible, capabilities) &&
        (editing || !hidden.has(page.path) || page.path === current)
    );
  const groups = RAIL_GROUPS.map((group) => ({ ...group, pages: railPages(group.pages) }));
  const hasCorpSide = groups.some((group) => group.id === 'corp' && group.pages.length > 0);
  const shownSide = hasCorpSide ? side : 'pilot';
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const reveal = () => {
      const marked = nav.querySelectorAll('[aria-current="page"]');
      const item = marked[marked.length - 1];
      if (!item) return;
      const box = nav.getBoundingClientRect();
      const { top, bottom } = item.getBoundingClientRect();
      const offset = top < box.top ? top - box.top : bottom > box.bottom ? bottom - box.bottom : 0;
      if (offset !== 0) nav.scrollBy?.({ top: offset });
    };
    reveal();
    const grown = typeof MutationObserver === 'undefined' ? null : new MutationObserver(reveal);
    grown?.observe(nav, { childList: true, subtree: true });
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal);
    resized?.observe(nav);
    const settle = () => {
      grown?.disconnect();
      resized?.disconnect();
    };
    const userEvents = ['pointerdown', 'wheel', 'focusin', 'keydown'] as const;
    for (const type of userEvents) nav.addEventListener(type, settle, { passive: true });
    return () => {
      settle();
      for (const type of userEvents) nav.removeEventListener(type, settle);
    };
  }, [current, shownSide]);

  const sideOption = (value: RailSide) => {
    const label = t(`nav.side.${value}`);
    const flagged =
      value !== shownSide &&
      groups.some(
        (group) =>
          sideOf(group.id) === value &&
          group.pages.some((page) => {
            const { attention, badge } = navBadge(page.path);
            return attention || (badge ?? 0) > 0;
          })
      );
    const attentionLabel = flagged ? t('nav.needsAttention', { label }) : undefined;
    return { value, label, attentionLabel };
  };

  return (
    <>
      <GoToButton />
      {hasCorpSide && (
        <div className="mx-2 mt-2 shrink-0">
          <SegmentedControl
            label={t('nav.side.label')}
            options={[sideOption('pilot'), sideOption('corp')]}
            value={shownSide}
            onChange={(value) => setSide((state) => ({ ...state, value }))}
            fill
            size="sm"
          />
        </div>
      )}
      {editing && (
        <div className="mx-2 mt-2 shrink-0 rounded-xs border border-accent-dim bg-panel-2 p-2 text-xs text-text">
          <p>{t('nav.editHint')}</p>
          <Button
            ref={doneRef}
            size="sm"
            className="mt-2"
            onClick={() => {
              setEditing(false);
              const keepsCorp = RAIL_GROUPS.some(
                (group) =>
                  group.id === 'corp' &&
                  group.pages.some(
                    (page) =>
                      isNavPageAvailable(page, corpVisible, capabilities) &&
                      (!hidden.has(page.path) || page.path === current)
                  )
              );
              if (!keepsCorp) setSide((state) => ({ ...state, value: 'pilot' }));
              focusAfterCommit(editRef);
            }}
          >
            {t('nav.editDone')}
          </Button>
        </div>
      )}
      <nav
        ref={navRef}
        aria-label={t('nav.railLabel')}
        className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2"
      >
        {groups.map((group) => {
          if (sideOf(group.id) !== shownSide || group.pages.length === 0) {
            return null;
          }
          const headed = group.labelKey !== null && group.id !== 'corp';
          return (
            <Fragment key={group.id}>
              {headed && (
                <NavGroupLabel id={`${groupId}-${group.id}`}>{t(group.labelKey!)}</NavGroupLabel>
              )}
              <div
                role={headed ? 'group' : undefined}
                aria-labelledby={headed ? `${groupId}-${group.id}` : undefined}
                className="flex flex-col gap-0.5"
              >
                {group.pages.map((page) => (
                  <RailPage
                    key={page.path}
                    page={page}
                    locked={visitorLocked(
                      visitor,
                      page.path,
                      page.gating === 'scope' && locked.has(page.path)
                    )}
                    visitor={visitor}
                    hidden={hidden.has(page.path)}
                    editing={editing}
                    {...navBadge(page.path)}
                  />
                ))}
              </div>
            </Fragment>
          );
        })}
        {!editing && (
          <button
            ref={editRef}
            type="button"
            onClick={() => {
              setEditing(true);
              focusAfterCommit(doneRef);
            }}
            className={cx(
              'mt-1 flex min-h-7 items-center gap-1.5 rounded-xs px-2 text-left text-[0.6875rem] text-text-dim hover:text-text',
              rowInteractiveClassName,
              focusRingClassName
            )}
          >
            <Icon.NavHidden aria-hidden="true" size={Icon.ICON_SIZE.sm} />
            {t('nav.customize')}
          </button>
        )}
      </nav>
    </>
  );
});
