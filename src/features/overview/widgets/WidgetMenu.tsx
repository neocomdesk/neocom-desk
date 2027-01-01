import { useId, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  DisabledMenuItem,
  MenuCheckboxItem,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  Modal,
  OpenInNewTabMenuItem,
  RowActionsMenu,
  TextInput,
  useOpenAfterMenu,
} from '@/components/ui';
import { kindSumsAcrossCharacters } from './data/models';
import { useAccountCorporations } from '@/features/corp/accountCorporationsContext';
import { boardKey, readScope, useWidgetBoard } from './board';
import { useOverviewEdit } from './editContext';
import { getKind, rangeAppliesTo, showOf, widgetKeys } from './kinds';
import { LAYER_IDS, toggleHidden } from '@/engine/netWorth/series';
import { LAYER_LABEL_KEYS } from '@/features/netWorth/layerMeta';
import { CHARACTER_BOARD_ITEM_KINDS } from '@/engine/character/board';
import { checkedState, kindHasFilterRow } from '@/features/character/calendarKindFilter';
import {
  hiddenKindCount,
  kindVisibility,
  toggleHiddenKind,
} from '@/engine/character/kindVisibility';
import { KindGlyph } from '@/features/character/CalendarKindFilterMenu';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { useFeedStore } from './data/feedStoreContext';
import { TrendHubsSub, TrendItemsDialog } from './TrendPicks';
import { DEFAULT_PLEX_PER_30_DAYS } from '@/engine/omegaCoverage';
import {
  isPlexPlan,
  MAX_PLEX_PLAN,
  MAX_WIDGETS,
  CALENDAR_EVENTS_CHOICES,
  DEFAULT_RAIDS_RADIUS,
  RAIDS_RADII,
  RAIDS_WHERES,
  type RaidsWhere,
  corpScope,
  LEGACY_PROFIT_SOURCE,
  PROFIT_SOURCES,
  type ProfitSource,
  CAMPAIGN_FACTIONS,
  type CampaignFaction,
  rangesOf,
  type CalendarEventsChoice,
  type Widget,
  type WidgetScope,
} from './layout';
import type { WidgetShow, WidgetView } from './kinds';
import type { MenuTable } from './Widget';
import { COLUMN_BUDGET, shownPick, togglePick } from './tableModel';
import { DialogFooter } from '@/components/ui/DialogFooter';

function RenameDialog({
  widget,
  fallbackTitle,
  open,
  onClose,
}: {
  widget: Widget;
  fallbackTitle: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { rename } = useOverviewEdit();
  const [draft, setDraft] = useState(widget.title ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const labelId = useId();
  const currentTitle = widget.title ?? fallbackTitle;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('overview.menu.renameTitle', { title: currentTitle })}
      initialFocusRef={inputRef}
    >
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          rename(widget.id, draft);
          onClose();
        }}
      >
        <label id={labelId} htmlFor={`${labelId}-field`} className="grid gap-1 text-xs">
          <span className="font-semibold">{t('overview.menu.renameLabel')}</span>
          <TextInput
            id={`${labelId}-field`}
            ref={inputRef}
            value={draft}
            maxLength={60}
            placeholder={fallbackTitle}
            aria-describedby={hintId}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <p id={hintId} className="text-xs text-text-dim">
          {t('overview.menu.renameHint', { title: fallbackTitle })}
        </p>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('overview.menu.renameCancel')}
          </Button>
          <Button type="submit" variant="primary">
            {t('overview.menu.renameSave')}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function PlexPlanDialog({
  widget,
  title,
  open,
  onClose,
}: {
  widget: Widget;
  title: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { setPlexPer30Days } = useOverviewEdit();
  const [draft, setDraft] = useState(String(widget.plexPer30Days ?? DEFAULT_PLEX_PER_30_DAYS));
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const fieldId = useId();
  const value = Number(draft);
  const valid = draft.trim() !== '' && isPlexPlan(value);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('overview.menu.plexPlanTitle', { title })}
      initialFocusRef={inputRef}
    >
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          setPlexPer30Days(widget.id, value);
          onClose();
        }}
      >
        <label htmlFor={fieldId} className="grid gap-1 text-xs">
          <span className="font-semibold">{t('overview.menu.plexPlanLabel')}</span>
          <TextInput
            id={fieldId}
            ref={inputRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_PLEX_PLAN}
            step={1}
            value={draft}
            aria-describedby={hintId}
            aria-invalid={!valid}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <p id={hintId} className="text-xs text-text-dim">
          {t('overview.menu.plexPlanHint')}
        </p>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('overview.menu.plexPlanCancel')}
          </Button>
          <Button
            type="submit"
            variant="primary"
            aria-disabled={!valid || undefined}
            aria-describedby={hintId}
          >
            {t('overview.menu.plexPlanSave')}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}

function ColumnsSub({ widget, table }: { widget: Widget; table: MenuTable }) {
  const { t } = useTranslation();
  const edit = useOverviewEdit();
  const { columns, size } = table;
  const ticked = shownPick(columns, size, widget.columns);
  const budget = COLUMN_BUDGET[size];
  return (
    <MenuSub>
      <MenuSubTrigger>{t('overview.menu.columns')}</MenuSubTrigger>
      <MenuSubContent className="min-w-56">
        <MenuLabel>{columns[0]?.label || t('overview.menu.columnsFirst')}</MenuLabel>
        {columns.slice(1).map((column) => (
          <MenuCheckboxItem
            key={column.key}
            checked={ticked.includes(column.key)}
            disabled={ticked.length === 1 && ticked[0] === column.key}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() =>
              edit.setColumns(widget.id, togglePick(columns, size, widget.columns, column.key))
            }
          >
            {column.label}
          </MenuCheckboxItem>
        ))}
        {Number.isFinite(budget) && (
          <p className="px-2 pb-1 text-xs text-text-dim">
            {t('overview.menu.columnsBudget', { count: budget - 1 })}
          </p>
        )}
        <MenuSeparator />
        {(widget.columns ?? []).length === 0 ? (
          <DisabledMenuItem reason={t('overview.menu.columnsAlreadyDefault')}>
            {t('overview.menu.columnsDefault')}
          </DisabledMenuItem>
        ) : (
          <MenuItem
            onSelect={(event) => {
              event.preventDefault();
              edit.setColumns(widget.id, []);
            }}
          >
            {t('overview.menu.columnsDefault')}
          </MenuItem>
        )}
      </MenuSubContent>
    </MenuSub>
  );
}

interface Choice {
  value: string;
  label: string;
  disabled?: boolean;
}

function ChoiceSub({
  label,
  value,
  choices,
  note,
  onChange,
}: {
  label: string;
  value: string | undefined;
  choices: readonly Choice[];
  note?: string | false;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation();
  const current = choices.find((choice) => choice.value === value);
  return (
    <MenuSub>
      <MenuSubTrigger>
        {current ? t('overview.menu.current', { label, value: current.label }) : label}
      </MenuSubTrigger>
      <MenuSubContent>
        <MenuRadioGroup value={value} onValueChange={onChange}>
          {choices.map((choice) => (
            <MenuRadioItem key={choice.value} value={choice.value} disabled={choice.disabled}>
              {choice.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        {note && <p className="max-w-64 px-2 pb-1 text-xs text-text-dim">{note}</p>}
      </MenuSubContent>
    </MenuSub>
  );
}

function RangeSub({ widget }: { widget: Widget }) {
  const { t } = useTranslation();
  const edit = useOverviewEdit();
  const ranges = rangesOf(widget.kind);
  return (
    <ChoiceSub
      label={t('overview.menu.range')}
      value={String(widget.range ?? getKind(widget.kind)?.defaultRange)}
      choices={ranges.map((range) => ({
        value: String(range),
        label:
          range === 'all'
            ? t('overview.menu.rangeAll')
            : range === 365
              ? t('overview.menu.rangeYear')
              : t('overview.menu.rangeDays', { days: range }),
      }))}
      onChange={(next) => {
        const range = ranges.find((option) => String(option) === next);
        if (range !== undefined) edit.setRange(widget.id, range);
      }}
    />
  );
}

function CalendarTypesSub({ widget }: { widget: Widget }) {
  const { t } = useTranslation();
  const edit = useOverviewEdit();
  const store = useFeedStore();
  const data = useSyncExternalStore(store.subscribe, () => store.get().calendar)?.data;
  const hidden = widget.hiddenKinds ?? [];
  const state = {
    hidden,
    readable: new Set(data?.readableKinds ?? []),
    reauth: new Set(data?.reauthKinds ?? []),
  };
  return (
    <MenuSub>
      <MenuSubTrigger>
        {hidden.length === 0
          ? t('overview.menu.types')
          : t('overview.menu.typesHidden', { count: hiddenKindCount(hidden) })}
      </MenuSubTrigger>
      <MenuSubContent className="min-w-56">
        {CHARACTER_BOARD_ITEM_KINDS.filter((kind) => kindHasFilterRow(kind, state)).map((kind) => (
          <MenuCheckboxItem
            key={kind}
            checked={checkedState(kindVisibility(hidden, kind))}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() => edit.setHiddenKinds(widget.id, toggleHiddenKind(hidden, kind))}
          >
            <KindGlyph kind={kind} />
            <span className="flex-1">{t(KIND_LABEL[kind])}</span>
          </MenuCheckboxItem>
        ))}
        <MenuSeparator />
        {hidden.length === 0 ? (
          <DisabledMenuItem reason={t('overview.menu.showAllNothingHidden')}>
            {t('calendar.filter.showAll')}
          </DisabledMenuItem>
        ) : (
          <MenuItem
            onSelect={(event) => {
              event.preventDefault();
              edit.setHiddenKinds(widget.id, []);
            }}
          >
            {t('calendar.filter.showAll')}
          </MenuItem>
        )}
      </MenuSubContent>
    </MenuSub>
  );
}

export function WidgetMenu({
  widget,
  to = null,
  table = null,
  inert = false,
  children,
}: {
  widget: Widget;
  to?: string | null;
  table?: MenuTable | null;
  inert?: boolean;
  children: ReactElement;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const edit = useOverviewEdit();
  const board = useWidgetBoard();
  const corporations = useAccountCorporations();
  const { run, onCloseAutoFocus } = useOpenAfterMenu();
  const [renaming, setRenaming] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [picking, setPicking] = useState(false);
  const kind = getKind(widget.kind);
  if (!kind) return children;

  const fallbackTitle = t(widgetKeys(kind, widget.show).titleKey);
  const title = widget.title ?? fallbackTitle;
  const hasRange = rangeAppliesTo(kind, widget.show, widget.view);
  const canSum = kindSumsAcrossCharacters(widget.kind, widget);
  const offersScope =
    board.characterScope === 'always' || (canSum && board.allScopeOffered(widget.kind));
  const scopeKey = board.id === 'corp' ? 'corp.grid.menu' : 'overview.menu';
  const onAll = offersScope && canSum && readScope(board, widget) !== 'header';
  const showSums = (show: WidgetShow) =>
    !onAll || kindSumsAcrossCharacters(widget.kind, { ...widget, show });
  const someShowsOff = kind.shows.some((show) => !showSums(show));
  const hasColumns = table !== null && table.columns.length > 2;
  const index = edit.layout.widgets.findIndex((w) => w.id === widget.id);
  const last = edit.layout.widgets.length - 1;

  const items = (
    <>
      {to !== null && !inert && (
        <>
          <MenuItem onSelect={() => navigate(to)}>
            {t('overview.menu.openPage', { title })}
          </MenuItem>
          <OpenInNewTabMenuItem href={to} />
          <MenuSeparator />
        </>
      )}
      {kind.shows.length > 1 && (
        <ChoiceSub
          label={t('overview.menu.show')}
          value={showOf(kind, widget.show)}
          choices={kind.shows.map((show) => ({
            value: show,
            label: t(`overview.menu.showChoice.${show}`),
            disabled: !showSums(show),
          }))}
          note={someShowsOff && t(`${scopeKey}.showsOnOne`)}
          onChange={(next) => edit.setShow(widget.id, next as WidgetShow)}
        />
      )}
      {kind.views.length > 1 && (
        <ChoiceSub
          label={t('overview.menu.view')}
          value={widget.view}
          choices={kind.views.map((view) => ({
            value: view,
            label: t(`overview.menu.views.${view}`),
          }))}
          onChange={(next) => edit.setView(widget.id, next as WidgetView)}
        />
      )}
      {hasColumns && <ColumnsSub widget={widget} table={table} />}
      {offersScope && (
        <ChoiceSub
          label={t(`${scopeKey}.character`)}
          value={widget.scope}
          choices={[
            { value: 'header', label: t(`${scopeKey}.header`) },
            { value: 'all', label: t(`${scopeKey}.all`), disabled: !canSum },
            ...(board.id === 'corp'
              ? corporations.map((corporation) => ({
                  value: corpScope(corporation.id),
                  label: corporation.label.name,
                }))
              : []),
          ]}
          note={!canSum && t('overview.menu.nameOnly')}
          onChange={(next) => edit.setScope(widget.id, next as WidgetScope)}
        />
      )}
      {kind.hasCalendarEvents && (
        <>
          <CalendarTypesSub widget={widget} />
          <ChoiceSub
            label={t('overview.menu.events')}
            value={widget.calendarEvents ?? 'committed'}
            choices={CALENDAR_EVENTS_CHOICES.map((choice) => ({
              value: choice,
              label: t(`overview.menu.eventsChoice.${choice}`),
            }))}
            onChange={(next) => edit.setCalendarEvents(widget.id, next as CalendarEventsChoice)}
          />
        </>
      )}
      {hasRange && <RangeSub widget={widget} />}
      {kind.hasRaidsWhere && (
        <ChoiceSub
          label={t('overview.menu.where')}
          value={widget.raidsWhere ?? 'alliance'}
          choices={RAIDS_WHERES.map((where) => ({
            value: where,
            label: t(`overview.menu.whereChoice.${where}`),
          }))}
          onChange={(next) => edit.setRaidsWhere(widget.id, next as RaidsWhere)}
        />
      )}
      {kind.hasRaidsWhere && widget.raidsWhere === 'near' && (
        <ChoiceSub
          label={t('overview.menu.radius')}
          value={String(widget.raidsRadius ?? DEFAULT_RAIDS_RADIUS)}
          choices={RAIDS_RADII.map((jumps) => ({
            value: String(jumps),
            label: t('overview.menu.radiusJumps', { count: jumps }),
          }))}
          onChange={(next) => edit.setRaidsRadius(widget.id, Number(next))}
        />
      )}
      {kind.hasProfitSource && (
        <ChoiceSub
          label={t('overview.menu.profitSource')}
          value={widget.profitSource ?? LEGACY_PROFIT_SOURCE}
          choices={PROFIT_SOURCES.map((source) => ({
            value: source,
            label: t(`overview.menu.profitSourceChoice.${source}`),
          }))}
          onChange={(next) => edit.setProfitSource(widget.id, next as ProfitSource)}
        />
      )}
      {kind.hasCampaignFaction && (
        <ChoiceSub
          label={t('overview.menu.faction')}
          value={widget.campaignFaction ?? 'all'}
          choices={CAMPAIGN_FACTIONS.map((faction) => ({
            value: faction,
            label: t(`overview.menu.factionChoice.${faction}`),
          }))}
          onChange={(next) => edit.setCampaignFaction(widget.id, next as CampaignFaction)}
        />
      )}
      {kind.hasLayerPicker && (
        <MenuSub>
          <MenuSubTrigger>{t('overview.menu.layers')}</MenuSubTrigger>
          <MenuSubContent>
            {LAYER_IDS.map((id) => {
              const hidden = widget.hiddenLayers ?? [];
              const on = !hidden.includes(id);
              return (
                <MenuCheckboxItem
                  key={id}
                  checked={on}
                  disabled={on && toggleHidden(hidden, id, LAYER_IDS) === hidden}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(next) =>
                    next === on
                      ? undefined
                      : edit.setHiddenLayers(widget.id, [...toggleHidden(hidden, id, LAYER_IDS)])
                  }
                >
                  {t(LAYER_LABEL_KEYS[id])}
                </MenuCheckboxItem>
              );
            })}
          </MenuSubContent>
        </MenuSub>
      )}
      {kind.hasTrendSources && (
        <>
          <TrendHubsSub widget={widget} />
          <MenuItem onSelect={() => run(() => (inert ? undefined : setPicking(true)))}>
            {t('overview.menu.trendItems')}
          </MenuItem>
        </>
      )}
      {kind.hasPlexPlan && (
        <MenuItem onSelect={() => run(() => (inert ? undefined : setPlanning(true)))}>
          {t('overview.menu.plexPlan')}
        </MenuItem>
      )}
      {(kind.shows.length > 1 ||
        kind.views.length > 1 ||
        hasColumns ||
        offersScope ||
        hasRange ||
        kind.hasCalendarEvents ||
        kind.hasRaidsWhere ||
        kind.hasProfitSource ||
        kind.hasCampaignFaction ||
        kind.hasLayerPicker ||
        kind.hasTrendSources ||
        kind.hasPlexPlan) && <MenuSeparator />}
      <MenuItem onSelect={() => run(() => (inert ? undefined : setRenaming(true)))}>
        {t('overview.menu.rename')}
      </MenuItem>
      {edit.layout.widgets.length >= MAX_WIDGETS ? (
        <DisabledMenuItem reason={t('overview.menu.duplicateAtLimit')}>
          {t('overview.menu.duplicate')}
        </DisabledMenuItem>
      ) : (
        <MenuItem onSelect={() => edit.duplicate(widget.id)}>
          {t('overview.menu.duplicate')}
        </MenuItem>
      )}
      {index <= 0 ? (
        <DisabledMenuItem reason={t('overview.menu.alreadyTop')}>
          {t('overview.menu.top')}
        </DisabledMenuItem>
      ) : (
        <MenuItem onSelect={() => edit.moveEdge(widget.id, 'top')}>
          {t('overview.menu.top')}
        </MenuItem>
      )}
      {index < 0 || index >= last ? (
        <DisabledMenuItem reason={t('overview.menu.alreadyBottom')}>
          {t('overview.menu.bottom')}
        </DisabledMenuItem>
      ) : (
        <MenuItem onSelect={() => edit.moveEdge(widget.id, 'bottom')}>
          {t('overview.menu.bottom')}
        </MenuItem>
      )}
      <MenuSeparator />
      <MenuItem className="text-danger" onSelect={() => edit.remove(widget.id)}>
        {t(boardKey(board, 'menu.remove'))}
      </MenuItem>
    </>
  );

  return (
    <>
      <RowActionsMenu
        name={title}
        items={items}
        onCloseAutoFocus={onCloseAutoFocus}
        modal={!inert}
        linksKeepBrowserMenu
      >
        {children}
      </RowActionsMenu>
      {picking && (
        <TrendItemsDialog
          key={(widget.trendItems ?? []).join(',')}
          widget={widget}
          title={title}
          open
          onClose={() => setPicking(false)}
        />
      )}
      {planning && (
        <PlexPlanDialog widget={widget} title={title} open onClose={() => setPlanning(false)} />
      )}
      {renaming && (
        <RenameDialog
          key={widget.title ?? ''}
          widget={widget}
          fallbackTitle={fallbackTitle}
          open
          onClose={() => setRenaming(false)}
        />
      )}
    </>
  );
}
