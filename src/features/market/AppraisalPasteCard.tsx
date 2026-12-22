import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, LineNumberTextArea, Panel, StatChip, Tooltip } from '@/components/ui';
import { isApplePlatform, pasteDisplayKey } from '@/lib/shortcuts';
import { useTouchContext } from '@/lib/useMediaQuery';
import { countPasteLines, pasteBoxRows } from '@/engine/market/appraisalPaste';
import { formatVolume } from './format';
import { AppraisalBasisControls, type AppraisalBasisControlsProps } from './AppraisalBasisControls';
import type { AppraisalController } from './useAppraisal';

interface AppraisalPasteCardProps {
  actions: ReactNode;
  basis: AppraisalBasisControlsProps;
  controller: AppraisalController;
  appraiseFromForm: (run: () => void) => void;
  unmatchedNote: ReactNode;
  errorLines?: ReadonlySet<number>;
}

export function AppraisalPasteCard({
  actions,
  basis,
  controller,
  appraiseFromForm,
  unmatchedNote,
  errorLines,
}: AppraisalPasteCardProps) {
  const { t } = useTranslation();
  const { text, setText, loading } = controller;
  const touchContext = useTouchContext();
  return (
    <Panel title={t('market.appraisal.pasteTitle')} actions={actions}>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs text-text-dim" htmlFor="market-appraisal-text">
            {t('market.appraisal.pasteLabel')}
          </label>
          {controller.canAppraise && (
            <StatChip
              label={t('market.appraisal.linesLabel')}
              value={formatVolume(countPasteLines(text))}
            />
          )}
        </div>
        <LineNumberTextArea
          id="market-appraisal-text"
          value={text}
          errorLines={errorLines}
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
          className="text-[0.6875rem]"
        />

        <AppraisalBasisControls {...basis} />

        <div className="flex flex-wrap gap-2">
          <Button
            size="md"
            variant="primary"
            className="flex-1"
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
        </div>

        {unmatchedNote}
      </div>
    </Panel>
  );
}
