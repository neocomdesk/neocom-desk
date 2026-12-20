import { useTranslation } from 'react-i18next';
import type { AsyncLoad } from '@/lib/useAsyncLoad';
import {
  Button,
  IskFigureGroup,
  Panel,
  Spinner,
  textActionClassName,
  ValueList,
  ValueRow,
} from '@/components/ui';
import {
  originalBreakEven,
  type OriginalBreakEvenInput,
} from '@/engine/industry/originalBreakEven';
import { parsePositivePrice } from './planInputParsers';
import { IskOrDash } from './IskOrDash';
import { SourcingInput } from './SourcingInput';

interface InventionOriginalPanelProps {
  picked: { price: number | null } | null;
  cheapest: AsyncLoad<number | null>;
  copyPricePerRun: number | null;
  copyJobFee: number | null;
  build: OriginalBreakEvenInput['build'];
  inventionCostPerRun: number | null;
  fedPlanLinked: boolean;
  onFind?: () => void;
  onPriceChange: (price: number | undefined) => void;
  onRemove: () => void;
}

export function InventionOriginalPanel({
  picked,
  cheapest,
  copyPricePerRun,
  copyJobFee,
  build,
  inventionCostPerRun,
  fedPlanLinked,
  onFind,
  onPriceChange,
  onRemove,
}: InventionOriginalPanelProps) {
  const { t } = useTranslation();
  const cheapestPrice = cheapest.data ?? null;
  const price = picked ? picked.price : cheapestPrice;
  const breakEven = originalBreakEven({
    price,
    copyPricePerRun,
    copyJobFee,
    build,
    inventionCostPerRun,
  });
  return (
    <Panel title={t('industry.inventionPage.original.title')}>
      <IskFigureGroup>
        <ValueList>
          <ValueRow
            label={t(`industry.inventionPage.original.${picked ? 'price' : 'cheapest'}`)}
            value={
              picked ? (
                <SourcingInput
                  value={picked.price ?? undefined}
                  label={t('industry.inventionPage.original.price')}
                  inputMode="decimal"
                  widthClassName="w-28"
                  size="sm"
                  parse={(raw) => parsePositivePrice(picked.price ?? undefined, raw)}
                  onCommit={onPriceChange}
                />
              ) : (
                <CheapestValue cheapest={cheapest} />
              )
            }
          />
          <ValueRow
            label={t('industry.inventionPage.original.copies')}
            value={<IskOrDash value={copyPricePerRun} />}
          />
          <ValueRow
            label={t('industry.inventionPage.original.beats')}
            value={
              breakEven.attempts === null
                ? '—'
                : t('industry.inventionPage.original.attempts', { count: breakEven.attempts })
            }
          />
          {fedPlanLinked && (
            <ValueRow
              label={t('industry.inventionPage.original.pays')}
              value={
                breakEven.builtRuns === null
                  ? '—'
                  : t('industry.inventionPage.original.runs', { count: breakEven.builtRuns })
              }
            />
          )}
        </ValueList>
      </IskFigureGroup>
      {!fedPlanLinked && (
        <p className="mt-2 text-xs text-text-dim">{t('industry.inventionPage.original.link')}</p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        {onFind && (
          <Button size="sm" onClick={onFind}>
            {t(`industry.inventionPage.original.${picked ? 'change' : 'find'}`)}
          </Button>
        )}
        {picked && (
          <Button size="sm" variant="ghost" onClick={onRemove}>
            {t('industry.inventionPage.original.remove')}
          </Button>
        )}
      </div>
    </Panel>
  );
}

function CheapestValue({ cheapest }: { cheapest: AsyncLoad<number | null> }) {
  const { t } = useTranslation();
  if (cheapest.status === 'loading') return <Spinner label={t('common.loading')} />;
  if (cheapest.status === 'failed')
    return (
      <span className="inline-flex flex-wrap items-center justify-end gap-x-2">
        {t('industry.inventionPage.original.failed')}
        <button type="button" className={textActionClassName()} onClick={cheapest.retry}>
          {t('common.retry')}
        </button>
      </span>
    );
  if (cheapest.status === 'ready' && cheapest.data === null)
    return <span>{t('industry.inventionPage.original.none')}</span>;
  return <IskOrDash value={cheapest.data ?? null} />;
}
