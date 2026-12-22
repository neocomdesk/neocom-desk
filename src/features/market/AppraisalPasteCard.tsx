import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  StatChip,
  TextArea,
  Tooltip,
} from '@/components/ui';
import { formatAge } from '@/lib/age';
import { MD_UP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { countPasteLines, pasteBoxRows } from '@/engine/market/appraisalPaste';
import { recentLabel, type RecentAppraisal } from './appraisalRecent';
import { formatVolume } from './format';
import { AppraisalBasisControls, type AppraisalBasisControlsProps } from './AppraisalBasisControls';
import type { AppraisalController } from './useAppraisal';

const CLEAR_RECENT = 'clear';

interface AppraisalPasteCardProps {
  title: ReactNode;
  basis: AppraisalBasisControlsProps;
  controller: AppraisalController;
  recent: readonly RecentAppraisal[];
  setRecent: (next: readonly RecentAppraisal[]) => Promise<void>;
  openedAt: number;
  appraiseFromForm: (run: () => void) => void;
  unmatchedNote: ReactNode;
}

export function AppraisalPasteCard({
  title,
  basis,
  controller,
  recent,
  setRecent,
  openedAt,
  appraiseFromForm,
  unmatchedNote,
}: AppraisalPasteCardProps) {
  const { t } = useTranslation();
  const { text, setText, loading } = controller;
  const isDesktop = useMediaQuery(MD_UP_QUERY);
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
      title={title}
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
          value={text}
          onChange={(event) => setText(event.target.value)}
          onSubmitChord={() => {
            if (controller.canAppraise && !loading) appraiseFromForm(controller.appraise);
          }}
          rows={pasteBoxRows(text)}
          spellCheck={false}
          placeholder={t('market.appraisal.pastePlaceholder')}
          mono
          className="text-[0.6875rem]"
        />

        <AppraisalBasisControls {...basis} />

        <div className="flex flex-wrap gap-2">
          <Button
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
        </div>

        {unmatchedNote}
      </div>
    </Panel>
  );
}
