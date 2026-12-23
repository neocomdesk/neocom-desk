import { useTranslation } from 'react-i18next';
import { Button, Checkbox, MenuItem, RowMoreActions } from '@/components/ui';
import { GlyphMark } from '@/components/ui/GlyphMark';
import * as Icon from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { isPriceSpike } from '@/engine/market/priceVsMedian';
import type { Goal, PlanetType } from '@/engine/pi/goalTypes';
import { withArticle } from '../article';
import { Facts } from '../page/parts';
import { planetTypeName, units } from '../piText';
import type { GoalFix, GoalRowView } from './makeProductView';
import type { PlanPage } from './planPage';
import {
  amountText,
  blockerFacts,
  fixSends,
  fixText,
  gainText,
  goalLines,
  leavesShortText,
  priceSpikeText,
  restartLine,
  thinSalesText,
} from './planPageText';
import { Art, ProductMenu } from './planParts';
import { UnitsInput } from './UnitsInput';

function Fix({
  fix,
  page,
  onToggle,
}: {
  fix: GoalFix;
  page: PlanPage;
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { names, priced } = page;
  return (
    <label className="flex cursor-pointer items-start gap-2 touch:min-h-9">
      <Checkbox checked={fix.planned} onChange={() => onToggle(fix.id)} />
      <span className="min-w-0 flex-1">
        {fixText(t, fix, names)}{' '}
        {fixSends(t, fix, names).map((line) => (
          <span key={line} className="block text-xs text-text-dim">
            {line}{' '}
          </span>
        ))}
        {fix.leavesShort.map((short) => (
          <span key={short.typeId} className="block text-xs text-warning">
            {leavesShortText(t, short, names)}{' '}
          </span>
        ))}
      </span>
      {priced && fix.gainPerDay !== null && (
        <span
          className={`shrink-0 text-xs tabular-nums ${fix.gainPerDay > 0 ? 'text-success' : 'text-text-dim'}`}
        >
          {gainText(t, fix.gainPerDay)}
        </span>
      )}
    </label>
  );
}

const NEEDS_MORE = new Set<GoalRowView['status']>([
  'rebuild',
  'crowded',
  'too-many',
  'cannot-make',
]);

function newPlanetType(row: GoalRowView): PlanetType | null {
  for (const blocker of row.blockers) {
    if (blocker.kind !== 'missing-raw') continue;
    if (blocker.switchedOffPlanetIds.length + blocker.unmeasuredPlanetIds.length > 0) return null;
    return blocker.planetTypes[0] ?? null;
  }
  return null;
}

function ShortMark({ row }: { row: GoalRowView }) {
  const { t } = useTranslation();
  if (row.goalPerDay <= 0) {
    return <Icon.Warn className="size-4 shrink-0 text-warning" aria-hidden="true" />;
  }
  const made = Math.floor(row.madePerDay);
  return (
    <GlyphMark
      icon={Icon.Warn}
      className="text-warning"
      label={t('piPlan.page.goal.shortTip', {
        made: units(made),
        short: units(row.goalPerDay - made),
      })}
    />
  );
}

function GoalAnswer({
  row,
  page,
  onToggleFix,
}: {
  row: GoalRowView;
  page: PlanPage;
  onToggleFix: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { names, hub, show, priced } = page;
  const addType = newPlanetType(row);
  const restart = restartLine(t, row, names);
  const blockers = blockerFacts(t, row, names);
  return (
    <>
      <div className="min-w-0 space-y-1 text-sm">
        <p className="flex items-center gap-2 lg:min-h-7" aria-live="polite">
          {row.covered ? (
            <Icon.Done className="size-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <ShortMark row={row} />
          )}
          <span className="tabular-nums">{amountText(t, row)}</span>
          <ProgressBar
            label={names.type(row.typeId)}
            decorative
            value={row.madePerDay}
            max={row.goalPerDay || 1}
            tone={row.covered ? 'success' : 'warning'}
            className="flex-1"
          />
        </p>
        {restart && <p className="text-xs text-text-dim">{restart}</p>}
        {goalLines(t, row, names, hub.systemName).map((line) => (
          <p
            key={line}
            className={NEEDS_MORE.has(row.status) ? undefined : 'text-xs text-text-dim'}
          >
            {line}
          </p>
        ))}
        {priced && row.thin && (
          <p className="text-xs text-warning">{thinSalesText(t, row.thin, hub.regionName)}</p>
        )}
        {priced && row.vsMedianPct !== null && isPriceSpike(row.vsMedianPct) && (
          <p className="text-xs text-warning">{priceSpikeText(t, row.vsMedianPct)}</p>
        )}
      </div>
      <div className="min-w-0 space-y-2 text-sm lg:pt-1">
        {row.fixes.map((fix) => (
          <Fix key={fix.id} fix={fix} page={page} onToggle={onToggleFix} />
        ))}
        {blockers.length > 0 && (
          <Facts
            facts={blockers.map(({ key, label, lines }) => ({
              key,
              label,
              value: lines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              )),
            }))}
          />
        )}
        {NEEDS_MORE.has(row.status) &&
          (addType ? (
            <Button size="sm" onClick={() => show({ kind: 'planet', type: addType })}>
              {t('piPlan.page.goal.whatIf', { aType: withArticle(planetTypeName(t, addType)) })}
            </Button>
          ) : (
            <Button size="sm" onClick={() => show({ kind: 'chain', typeId: row.typeId })}>
              {t('piPlan.page.goal.whatItTakes')}
            </Button>
          ))}
      </div>
    </>
  );
}

export function GoalRow({
  goal,
  row,
  page,
  onChange,
  onRemove,
  onToggleFix,
}: {
  goal: Goal;
  row: GoalRowView | undefined;
  page: PlanPage;
  onChange: (unitsPerDay: number) => void;
  onRemove: () => void;
  onToggleFix: (id: string) => void;
}) {
  const { t } = useTranslation();
  const name = page.names.type(goal.typeId);
  return (
    <ProductMenu
      typeId={goal.typeId}
      name={name}
      extra={
        <MenuItem className="text-danger" onSelect={onRemove}>
          {t('piPlan.goalRemove', { name })}
        </MenuItem>
      }
    >
      <div className="relative grid gap-x-6 gap-y-3 border-t border-line px-3 py-3 first:border-t-0 lg:grid-cols-[17rem_1fr_1.4fr] lg:pr-13">
        <div className="flex items-center gap-2 self-start text-sm max-lg:pr-10">
          <Art typeId={goal.typeId} />
          <span className="min-w-0 flex-1 font-semibold">{name}</span>
          <UnitsInput
            value={goal.unitsPerDay}
            label={t('piPlan.goalRateLabel', { name })}
            onCommit={onChange}
          />
          <span className="text-xs text-text-dim">{t('piPlan.page.aDay')}</span>
        </div>
        {row && <GoalAnswer row={row} page={page} onToggleFix={onToggleFix} />}
        <div className="absolute top-3 right-3">
          <RowMoreActions />
        </div>
      </div>
    </ProductMenu>
  );
}
