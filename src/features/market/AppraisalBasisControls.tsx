import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { Checkbox, TextInput } from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { GrantNote } from '@/app/GrantNote';
import { type TradeHub } from '@/market/hubs';
import { HubField } from './HubMenu';
import { ASSETS_ENDPOINTS, type AppraisalOwnedPref } from './appraisalOwnedPref';
import { OwnedSystemPicker } from './OwnedSystemPicker';
import type { OwnedSystem, SystemPick } from './ownedScope';
import { MAX_PRICE_PERCENT, MIN_PRICE_PERCENT } from './pricePercent';

export interface AppraisalBasisControlsProps {
  shownHubId?: TradeHub['id'];
  onHubPicked?: (id: TradeHub['id']) => void;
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
}

export function AppraisalBasisControls({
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
}: AppraisalBasisControlsProps) {
  const { t } = useTranslation();
  const ownedReasonId = useId();
  const [ownedControlsLatched, setOwnedControlsLatched] = useState(false);
  const ownedChecked = ownedPref.enabled === true;
  if ((ownedControlsRequested || ownedChecked) && !ownedControlsLatched) {
    setOwnedControlsLatched(true);
  }
  const ownedControlsShown = ownedControlsLatched || ownedControlsRequested || ownedChecked;
  const checkboxBlocked = lacksAssets || characterId === null;
  const needsCharacter = characterId === null && !lacksAssets;
  return (
    <>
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
    </>
  );
}
