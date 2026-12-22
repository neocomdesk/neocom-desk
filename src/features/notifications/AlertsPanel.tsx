import { useEffect, useMemo, useRef, useState } from 'react';
import { useAccountCharacters } from '@/features/character/useCharacters';
import { useTranslation } from 'react-i18next';
import { type NotificationFeedRecord } from '@/db';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eyebrow,
  FilterChip,
  TabPanel,
  Tabs,
  ToastStack,
  plainTextActionClassName,
  textActionClassName,
  useDeferredCommits,
} from '@/components/ui';
import type { AlertsPanelRenderProps } from '@/components/ui/alertsPanelContext';
import { SETTINGS_TABS } from '@/app/pageTabs';
import { cx } from '@/lib/cx';
import { tabPath } from '@/lib/pageTabs';
import { formatCalendarTimestamp } from '@/lib/timestamp';
import { useFocusAfterCommit, type FocusCandidate } from '@/lib/useFocusAfterCommit';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { useNow } from '@/lib/useNow';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { AlertFires } from './AlertFires';
import { FIRES_PAGE } from './fires';
import { AlertGroupRow } from './AlertGroupRow';
import { sectionGroups } from './alertSections';
import { alertGroupLabel, groupAlertsByType, type AlertTypeGroup } from './alertGroups';
import {
  alertViewPath,
  bellBadge,
  filterByChip,
  markAllReadTargets,
  type AlertChip,
  usefulChips,
} from './dangerAlert';
import { DoneList } from './DoneList';
import { dismissFeedEntriesAndSync } from './feedSync';
import { groupCharacterLine } from './groupCharacters';
import { NotificationExplainer } from './NotificationExplainer';
import { isDismissOnView, setMutedForCharacters, useNotificationPreferences } from './preferences';
import {
  pruneExpired,
  snoozeEntries,
  snoozeUntil,
  useSnoozeStore,
  type SnoozeChoice,
} from './snooze';
import { useDevicePushState } from './useDevicePushState';
import { useVisibleAlertEntries } from './useUnreadAlertCount';

const LEAVE_MS = 400;

const NOTIFICATION_SETTINGS_PATH = tabPath(SETTINGS_TABS, 'notifications');

const MARK_ALL_DONE_ID = 'mark-all-done';

const TABS_ID = 'alerts-panel';

export function AlertsPanel({ variant, onClose }: AlertsPanelRenderProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const now = useNow();
  const feedEntries = useVisibleAlertEntries();
  const deferred = useDeferredCommits();
  const { hiddenIds } = deferred;
  const [sweptIds, setSweptIds] = useState<ReadonlySet<string>>(new Set());
  const allEntries = useMemo(
    () =>
      hiddenIds.has(MARK_ALL_DONE_ID)
        ? feedEntries.filter((entry) => !sweptIds.has(entry.id))
        : feedEntries,
    [feedEntries, hiddenIds, sweptIds]
  );
  const pushOn = useDevicePushState().kind === 'on';
  const [view, setView] = useState('inbox');
  const dismissOnView = useNotificationPreferences((state) => isDismissOnView(state.value));
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const [selectedChip, setSelectedChip] = useState<AlertChip>('all');
  const [opened, setOpened] = useState<ReadonlyMap<string, number>>(new Map());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const leaveTimers = useRef(new Map<string, number>());
  const reducedMotion = usePrefersReducedMotion();
  const { characters, namesById: nameById } = useAccountCharacters();
  const showCharacter = characters.length > 1;
  const nameOf = (characterId: number) => nameById.get(characterId) ?? String(characterId);
  const focusAfterCommit = useFocusAfterCommit();
  const rootRef = useRef<HTMLDivElement>(null);
  const sheet = variant === 'sheet';

  useEffect(() => {
    const timers = leaveTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
    };
  }, []);

  const allGroups = useMemo(() => groupAlertsByType(allEntries), [allEntries]);
  const liveGroups = useMemo(
    () => (hiddenIds.size === 0 ? allGroups : allGroups.filter((g) => !hiddenIds.has(g.key))),
    [allGroups, hiddenIds]
  );
  const entries = useMemo(() => liveGroups.flatMap((group) => group.entries), [liveGroups]);
  const chips = useMemo(() => usefulChips(liveGroups), [liveGroups]);
  const chip = chips.includes(selectedChip) ? selectedChip : 'all';
  const rendered = useMemo(
    () => filterByChip(allGroups, chip).filter((g) => !hiddenIds.has(g.key) || leaving.has(g.key)),
    [allGroups, chip, hiddenIds, leaving]
  );
  const sections = useMemo(() => sectionGroups(rendered), [rendered]);
  const live = useMemo(
    () => sections.flatMap((section) => section.groups).filter((g) => !leaving.has(g.key)),
    [sections, leaving]
  );
  const { count } = useMemo(() => bellBadge(entries), [entries]);
  const readable = useMemo(() => markAllReadTargets(entries), [entries]);

  const rowControls = (key: string | undefined): FocusCandidate[] =>
    key === undefined
      ? []
      : [
          () =>
            rootRef.current?.querySelector<HTMLElement>(
              `[data-group-key="${key}"] [data-dismiss-target]`
            ),
          () =>
            rootRef.current?.querySelector<HTMLElement>(
              `[data-group-key="${key}"] [data-row-cover]`
            ),
        ];
  const heading = () => rootRef.current?.querySelector<HTMLElement>('h2');

  function focusNeighbour(key: string) {
    const index = live.findIndex((g) => g.key === key);
    focusAfterCommit(
      ...rowControls(live[index + 1]?.key),
      ...rowControls(live[index - 1]?.key),
      heading
    );
  }

  function setShown(key: string, shown: number | null) {
    setOpened((prev) => {
      const next = new Map(prev);
      if (shown === null) next.delete(key);
      else next.set(key, shown);
      return next;
    });
  }

  function dismissFire(
    group: AlertTypeGroup,
    ordered: readonly NotificationFeedRecord[],
    fireIndex: number
  ) {
    const fireControl = (id: string | undefined) =>
      id === undefined
        ? null
        : () => rootRef.current?.querySelector<HTMLElement>(`[data-fire-id="${id}"] button`);
    const listStays = ordered.length > 2;
    focusAfterCommit(
      listStays ? fireControl(ordered[fireIndex + 1]?.id) : null,
      listStays ? fireControl(ordered[fireIndex - 1]?.id) : null,
      ...rowControls(group.key),
      heading
    );
    void dismissFeedEntriesAndSync([ordered[fireIndex]]);
  }

  function stopLeaving(key: string) {
    window.clearTimeout(leaveTimers.current.get(key));
    leaveTimers.current.delete(key);
    setLeaving((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }

  function startLeaving(key: string) {
    if (reducedMotion) return;
    setLeaving((prev) => new Set(prev).add(key));
    window.clearTimeout(leaveTimers.current.get(key));
    leaveTimers.current.set(
      key,
      window.setTimeout(() => stopLeaving(key), LEAVE_MS)
    );
  }

  function removeWithUndo(group: AlertTypeGroup, message: string, commit: () => Promise<void>) {
    focusNeighbour(group.key);
    startLeaving(group.key);
    deferred.defer({ id: group.key, message, commit });
  }

  function dismissGroup(group: AlertTypeGroup, label: string) {
    removeWithUndo(
      group,
      group.count > 1
        ? t('alerts.panel.undoDismissedMany', { title: label, count: group.count })
        : t('alerts.panel.undoDismissed', { title: label }),
      () => dismissFeedEntriesAndSync(group.entries)
    );
  }

  function accountCharacterIds(group: AlertTypeGroup): number[] {
    const ids = new Set<number>();
    if (activeCharacterId !== null) ids.add(activeCharacterId);
    for (const character of characters) ids.add(character.characterId);
    for (const id of group.characterIds) ids.add(id);
    return [...ids];
  }

  function stopGroup(group: AlertTypeGroup, label: string) {
    const characterIds = accountCharacterIds(group);
    removeWithUndo(
      group,
      t(showCharacter ? 'alerts.panel.undoStopped' : 'alerts.panel.undoStoppedOne', {
        title: label,
      }),
      async () => {
        await setMutedForCharacters(characterIds, group.target, true);
        await dismissFeedEntriesAndSync(group.entries);
      }
    );
  }

  function snoozeGroup(group: AlertTypeGroup, label: string, choice: SnoozeChoice) {
    const ids = group.entries.map((entry) => entry.id);
    const until = snoozeUntil(choice);
    const message = t('alerts.panel.undoSnoozed', {
      title: label,
      time: formatCalendarTimestamp(new Date(until)),
    });
    removeWithUndo(group, message, () => {
      const { value, setValue } = useSnoozeStore.getState();
      return setValue(snoozeEntries(pruneExpired(value, Date.now()), ids, until));
    });
  }

  function undo(id: string) {
    stopLeaving(id);
    deferred.undo(id);
  }

  return (
    <div ref={rootRef} className="text-sm">
      <div
        className={
          sheet
            ? 'sr-only'
            : 'sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-panel px-3.5 py-2'
        }
      >
        <h2 tabIndex={-1} className="text-sm font-semibold focus:outline-none">
          {t('alerts.panel.title')}
        </h2>
        <span className="flex items-center gap-3">
          {!sheet && (
            <button type="button" className={textActionClassName()} onClick={onClose}>
              {t('alerts.panel.close')}
            </button>
          )}
        </span>
      </div>

      <NotificationExplainer />

      <div className="flex min-h-10 items-center gap-2 border-b border-line pr-3.5">
        <Tabs
          tabsId={TABS_ID}
          className="min-w-0 flex-1 [&_[role=tablist]]:border-b-0!"
          label={t('alerts.panel.viewsLabel')}
          value={view}
          onChange={setView}
          tabs={[
            {
              id: 'inbox',
              label: t('alerts.panel.tabInbox'),
              count: count > 0 ? count : undefined,
            },
            { id: 'done', label: t('alerts.panel.tabDone') },
          ]}
        />
        {view === 'inbox' && readable.length > 0 && (
          <button
            type="button"
            className={textActionClassName()}
            aria-disabled={hiddenIds.has(MARK_ALL_DONE_ID) || undefined}
            onClick={() => {
              if (hiddenIds.has(MARK_ALL_DONE_ID)) return;
              focusAfterCommit(heading);
              const swept = readable;
              setSweptIds(new Set(swept.map((entry) => entry.id)));
              deferred.defer({
                id: MARK_ALL_DONE_ID,
                message: t('alerts.panel.undoMarkedDone', { count: swept.length }),
                commit: () => dismissFeedEntriesAndSync(swept),
              });
            }}
          >
            {t('alerts.panel.markAllDone')}
          </button>
        )}
      </div>

      <TabPanel tabsId={TABS_ID} tabId={view}>
        {view === 'done' ? (
          <DoneList now={now} showCharacter={showCharacter} nameOf={nameOf} onNavigate={onClose} />
        ) : (
          <>
            {chips.length > 0 && (
              <div
                role="group"
                aria-label={t('alerts.panel.chipsLabel')}
                className="edge-fade-x flex gap-1.5 overflow-x-auto overscroll-x-contain border-b border-line px-3.5 py-2 *:shrink-0"
              >
                {chips.map((id) => (
                  <FilterChip
                    key={id}
                    label={t(`alerts.panel.chip.${id}`)}
                    selected={chip === id}
                    onToggle={() => setSelectedChip(id)}
                    size={sheet ? 'md' : 'sm'}
                  />
                ))}
              </div>
            )}

            {rendered.length === 0 ? (
              <p className="px-3.5 py-8 text-center text-xs text-text-dim">
                {t('alerts.panel.emptyHint')}
              </p>
            ) : (
              sections.map((section) => (
                <section key={section.id}>
                  <Eyebrow
                    as="h3"
                    className={cx(
                      'border-b border-line bg-panel-2 px-3.5 py-1.5',
                      section.id === 'danger' && 'text-danger!'
                    )}
                  >
                    {t(`alerts.panel.section.${section.id}`)}
                  </Eyebrow>
                  <ul>
                    {section.groups.map((group) => {
                      const label = alertGroupLabel(t, group.target);
                      const shown = opened.get(group.key);
                      const many = group.count > 1;
                      return (
                        <AlertGroupRow
                          key={group.key}
                          group={group}
                          label={label}
                          now={now}
                          shown={shown}
                          leaving={leaving.has(group.key)}
                          onOpen={() => {
                            if (dismissOnView) void dismissFeedEntriesAndSync(group.entries);
                            navigate(alertViewPath(group.key));
                            onClose();
                          }}
                          onToggle={() =>
                            setShown(group.key, shown === undefined ? FIRES_PAGE : null)
                          }
                          onDismiss={() => dismissGroup(group, label)}
                          onAcknowledge={() => {
                            focusNeighbour(group.key);
                            void dismissFeedEntriesAndSync(group.entries);
                          }}
                          characterLine={
                            showCharacter ? groupCharacterLine(t, group, nameOf) : undefined
                          }
                          newestCharacterName={
                            showCharacter ? nameOf(group.entries[0].characterId) : null
                          }
                          onSnooze={(choice) => snoozeGroup(group, label, choice)}
                          onStop={() => stopGroup(group, label)}
                          onSettings={() => {
                            navigate({
                              pathname: NOTIFICATION_SETTINGS_PATH,
                              search: `?search=${encodeURIComponent(label)}`,
                            });
                            onClose();
                          }}
                        >
                          {many && shown !== undefined && (
                            <AlertFires
                              group={group}
                              shown={shown}
                              now={now}
                              nameOf={nameOf}
                              onShowMore={() => setShown(group.key, shown + FIRES_PAGE)}
                              onNavigate={(fire) => {
                                if (dismissOnView) void dismissFeedEntriesAndSync([fire]);
                                onClose();
                              }}
                              onDismiss={(ordered, index) => dismissFire(group, ordered, index)}
                            />
                          )}
                        </AlertGroupRow>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </>
        )}
      </TabPanel>

      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3.5 pt-2.5">
        <Link
          to={NOTIFICATION_SETTINGS_PATH}
          className={plainTextActionClassName('min-h-9 md:min-h-0')}
          onClick={onClose}
        >
          {t('alerts.panel.notifyMe')}
        </Link>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3.5 pt-1 pb-3 text-xs text-text-dim">
        <span>{pushOn ? t('alerts.panel.pushOn') : t('alerts.panel.pushOff')}</span>
      </div>

      <ToastStack
        items={deferred.items}
        undoLabel={t('alerts.panel.undo')}
        onUndo={undo}
        onClose={deferred.commit}
      />
    </div>
  );
}
