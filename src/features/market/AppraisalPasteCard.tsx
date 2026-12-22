import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  Button,
  Checkbox,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  StatChip,
  TextArea,
  TextInput,
  Tooltip,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { GrantNote } from '@/app/GrantNote';
import { formatAge } from '@/lib/age';
import { isApplePlatform, pasteDisplayKey } from '@/lib/shortcuts';
import { MD_UP_QUERY, useMediaQuery, useTouchContext } from '@/lib/useMediaQuery';
import {
  APPRAISAL_EXAMPLE_PASTE,
  countPasteLines,
  pasteBoxRows,
} from '@/engine/market/appraisalPaste';
import { type TradeHub } from '@/market/hubs';
import { HubField } from './HubMenu';
import { ASSETS_ENDPOINTS, type AppraisalOwnedPref } from './appraisalOwnedPref';
import { OwnedSystemPicker } from './OwnedSystemPicker';
import type { OwnedSystem, SystemPick } from './ownedScope';
import { recentLabel, type RecentAppraisal } from './appraisalRecent';
import { formatVolume } from './format';
import { MAX_PRICE_PERCENT, MIN_PRICE_PERCENT } from './pricePercent';
import type { AppraisalController } from './useAppraisal';
import { APPRAISAL_LIST_PARAM } from './useAppraisalListUrl';
import { SHARE_PARAM } from './sharedAppraisalSeed';

const CLEAR_RECENT = 'clear';

interface AppraisalPasteCardProps {
  shownHubId?: TradeHub['id'];
  onHubPicked?: (id: TradeHub['id']) => void;
  controller: AppraisalController;
  characterId: number | null;
  percentText: string;
  onPercentChange: (next: string) => void;
  minusOwned: boolean;
  ownedControlsRequested: boolean;
  ownedFailed: boolean;
  lacksAssets: boolean;
  ownedPref: AppraisalOwnedPref;
  setOwnedPref: (next: AppraisalOwnedPref) => Promise<void>;
  ownedSelection: SystemPick;
  ownedSystems: readonly OwnedSystem[];
  ownedReady: boolean;
  recent: readonly RecentAppraisal[];
  setRecent: (next: readonly RecentAppraisal[]) => Promise<void>;
  openedAt: number;
  appraiseFromForm: (run: () => void) => void;
  unmatchedNote: ReactNode;
}

export function AppraisalPasteCard({
  controller,
  shownHubId,
  onHubPicked,
  characterId,
  percentText,
  onPercentChange,
  minusOwned,
  ownedControlsRequested,
  ownedFailed,
  lacksAssets,
  ownedPref,
  setOwnedPref,
  ownedSelection,
  ownedSystems,
  ownedReady,
  recent,
  setRecent,
  openedAt,
  appraiseFromForm,
  unmatchedNote,
}: AppraisalPasteCardProps) {
  const { t } = useTranslation();
  const { text, setText, loading } = controller;
  const ownedReasonId = useId();
  const [ownedControlsLatched, setOwnedControlsLatched] = useState(false);
  const ownedChecked = ownedPref.enabled === true;
  if ((ownedControlsRequested || ownedChecked) && !ownedControlsLatched) {
    setOwnedControlsLatched(true);
  }
  const ownedControlsShown = ownedControlsLatched || ownedControlsRequested || ownedChecked;
  const checkboxBlocked = lacksAssets || characterId === null;
  const needsCharacter = characterId === null && !lacksAssets;
  const isDesktop = useMediaQuery(MD_UP_QUERY);
  const touchContext = useTouchContext();
  const [searchParams] = useSearchParams();
  const importPending =
    controller.submitted === '' &&
    (searchParams.has(APPRAISAL_LIST_PARAM) || searchParams.has(SHARE_PARAM));
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const appraiseRef = useRef<HTMLButtonElement>(null);
  const recentPicker =
    recent.length > 0 ? (
      <Select
        value=""
        onValueChange={(value) => {
          if (value === CLEAR_RECENT) void setRecent([]);
          else appraiseFromForm(() => controller.appraiseText(recent[Number(value)]?.text ?? ''));
        }}
      >
        <SelectTrigger
          size="sm"
          aria-label={t('market.appraisal.recentPlaceholder')}
          className="w-32 max-w-full min-w-0"
        >
          <SelectValue placeholder={t('market.appraisal.recentPlaceholder')} />
        </SelectTrigger>
        <SelectContent>
          {recent.map((entry, index) => {
            const { names, more } = recentLabel(entry.text);
            return (
              <SelectItem key={entry.text} value={String(index)}>
                {t(more > 0 ? 'market.appraisal.recentLabelMore' : 'market.appraisal.recentLabel', {
                  names: names.join(', '),
                  count: more,
                  age: formatAge(openedAt - entry.savedAt, t),
                })}
              </SelectItem>
            );
          })}
          <SelectSeparator />
          <SelectItem value={CLEAR_RECENT} className="text-text-dim">
            {t('market.appraisal.clearRecent')}
          </SelectItem>
        </SelectContent>
      </Select>
    ) : null;
  return (
    <Panel
      title={t('market.appraisal.pasteTitle')}
      actions={isDesktop ? undefined : (recentPicker ?? undefined)}
      meta={
        controller.canAppraise ? (
          <StatChip
            label={t('market.appraisal.linesLabel')}
            value={formatVolume(countPasteLines(text))}
          />
        ) : undefined
      }
    >
      <div className="flex flex-col gap-2">
        {isDesktop && recentPicker}
        <label className="block text-xs text-text-dim" htmlFor="market-appraisal-text">
          {t('market.appraisal.pasteLabel')}
        </label>
        <TextArea
          id="market-appraisal-text"
          ref={textAreaRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onSubmitChord={() => {
            if (controller.canAppraise && !loading) appraiseFromForm(controller.appraise);
          }}
          rows={pasteBoxRows(text)}
          spellCheck={false}
          placeholder={t('market.appraisal.pastePlaceholder', {
            context: touchContext,
            key: pasteDisplayKey(isApplePlatform()),
          })}
          mono
          className="text-[0.6875rem]"
        />

        <div className="flex items-center gap-2">
          <label className={eyebrowClassName} htmlFor="market-appraisal-percent">
            {t('market.appraisal.pricePercentLabel')}
          </label>
          <TextInput
            id="market-appraisal-percent"
            size="sm"
            type="number"
            inputMode="decimal"
            min={MIN_PRICE_PERCENT}
            max={MAX_PRICE_PERCENT}
            value={percentText}
            onChange={(event) => onPercentChange(event.target.value)}
            className="field-no-spinner w-16 text-right"
          />
          <HubField
            area="appraisal"
            shownHubId={shownHubId}
            onPicked={onHubPicked}
            size="sm"
            label={t('market.tradeHub')}
            className="min-w-0 flex-1"
          />
        </div>

        {ownedControlsShown && (
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-2">
              <label className={`flex items-center gap-2 text-xs ${tappableRowClassName}`}>
                <Checkbox
                  checked={minusOwned}
                  aria-disabled={checkboxBlocked || undefined}
                  aria-describedby={needsCharacter ? ownedReasonId : undefined}
                  onChange={(event) => {
                    if (checkboxBlocked) return;
                    void setOwnedPref({ ...ownedPref, enabled: event.target.checked });
                  }}
                />
                {t('market.appraisal.minusOwned')}
              </label>
              <OwnedSystemPicker
                disabled={!minusOwned || !ownedReady}
                systems={ownedSystems}
                selection={ownedSelection}
                onChange={(next) => void setOwnedPref({ ...ownedPref, systems: next })}
              />
              <label
                className={`flex w-full items-center gap-2 pl-6 text-xs ${tappableRowClassName}`}
              >
                <Checkbox
                  checked={ownedPref.includeShips}
                  disabled={!minusOwned}
                  onChange={(event) =>
                    void setOwnedPref({ ...ownedPref, includeShips: event.target.checked })
                  }
                />
                {t('market.appraisal.minusOwnedIncludeShips')}
              </label>
              {ownedFailed && (
                <p role="status" className="w-full text-xs text-warning">
                  {t('market.appraisal.minusOwnedFailed')}
                </p>
              )}
            </div>
            {needsCharacter && (
              <p id={ownedReasonId} className="text-[0.6875rem] text-text-dim">
                {t('market.appraisal.minusOwnedNeedsCharacter')}
              </p>
            )}
            {lacksAssets && (
              <GrantNote
                {...(characterId !== null ? { characterId } : {})}
                endpoints={ASSETS_ENDPOINTS}
                title={t('market.appraisal.minusOwnedGrantTitle')}
              />
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            ref={appraiseRef}
            size="md"
            variant="primary"
            className="max-sm:w-full"
            onClick={() => appraiseFromForm(controller.appraise)}
            loading={loading}
            aria-disabled={!controller.canAppraise || undefined}
          >
            {t('market.appraisal.appraise')}
          </Button>
          <Tooltip content={text === '' ? t('market.appraisal.clearEmpty') : null}>
            <Button size="md" onClick={controller.clear} aria-disabled={text === '' || undefined}>
              {t('market.appraisal.clear')}
            </Button>
          </Tooltip>
          {text === '' && !importPending && (
            <Button
              size="md"
              onClick={() => {
                setText(APPRAISAL_EXAMPLE_PASTE);
                (touchContext ? appraiseRef : textAreaRef).current?.focus();
              }}
            >
              {t('market.appraisal.useExample')}
            </Button>
          )}
        </div>

        {unmatchedNote}
      </div>
    </Panel>
  );
}
