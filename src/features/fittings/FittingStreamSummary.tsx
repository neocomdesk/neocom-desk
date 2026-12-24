import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { HardpointKindOf } from '@/engine/fittings/hardpoints';
import type { SupportKind, SupportRow } from '@/engine/fittings/support';
import type { Fitting, FittingStats } from '@/engine/fittings/types';
import type { Appraisal } from '@/engine/market/appraisal';
import type { Translate } from '@/lib/translate';
import { rangeLines } from './rangeText';
import { fmt0, fmt1 } from './stats/fixedFormat';
import { IskLabel } from './stats/PriceBody';
import { formatEhp } from './stats/resistFormat';
import { resistRows } from './stats/resistRows';
import { ResistTable } from './stats/ResistTable';
import { joinDetail } from './statKit';
import { supportAmountText } from './supportText';

const LEAD_SUPPORT: ReadonlySet<SupportKind> = new Set([
  'remoteShield',
  'remoteArmor',
  'remoteHull',
  'neutralizer',
  'capTransfer',
]);

const MODULE_ROWS_BESIDE_RESISTS = 3;

interface ModuleLine {
  key: string;
  count: number;
  typeId: number;
  detail: ReactNode;
}

function unloadedWeapons(fitting: Fitting, kindOf: HardpointKindOf): ReadonlyMap<number, number> {
  const counts = new Map<number, number>();
  for (const { slot, typeId, chargeTypeId } of fitting.modules) {
    if (slot !== 'high' || chargeTypeId !== undefined || !kindOf(typeId)) continue;
    counts.set(typeId, (counts.get(typeId) ?? 0) + 1);
  }
  return counts;
}

interface Lead {
  label: string;
  value: string;
  supportRow?: SupportRow;
}

function leadOf(stats: FittingStats, t: Translate): Lead | null {
  const { offense, support } = stats;
  if (offense.dps > 0) {
    return {
      label: t('fittings.stats.section.offense'),
      value: t('fittings.stats.weaponDps', { value: fmt0(offense.dps) }),
    };
  }
  if (offense.chargelessWeaponCount > 0) {
    return { label: t('fittings.stats.section.offense'), value: '—' };
  }
  const row = support.rows.find(({ kind }) => LEAD_SUPPORT.has(kind));
  return row
    ? {
        label: t('fittings.stats.section.support'),
        value: supportAmountText(row, t),
        supportRow: row,
      }
    : null;
}

export function FittingStreamSummary({
  fitting,
  stats,
  price,
  typeName,
  hardpointKindOf,
}: {
  fitting: Fitting;
  stats: FittingStats | null;
  price: Appraisal | null;
  typeName: (typeId: number) => string;
  hardpointKindOf: HardpointKindOf;
}) {
  const { t } = useTranslation();
  const lead = stats && leadOf(stats, t);
  const figures: { label: string; value: ReactNode }[] = [];
  if (stats) {
    figures.push({ label: t('fittings.compare.headToHead.ehp'), value: formatEhp(stats.ehp) });
    if (stats.tank.sustainedEffective > 0) {
      figures.push({
        label: t('fittings.compare.headToHead.sustainedTank'),
        value: t('fittings.stats.unit.ehpPerSecond', {
          value: fmt1(stats.tank.sustainedEffective),
        }),
      });
    }
    figures.push({
      label: t('fittings.compare.headToHead.maxVelocity'),
      value: t('fittings.stats.maxVelocityMeta', { value: fmt0(stats.navigation.maxVelocity) }),
    });
  }
  if (price && price.totals.sell > 0) {
    figures.push({
      label: t('fittings.compare.headToHead.priceSell'),
      value: <IskLabel value={price.totals.sell} />,
    });
  }

  const modules: ModuleLine[] = stats
    ? [
        ...stats.offense.weapons.map((row, index) => ({
          key: `weapon-${index}`,
          count: row.count,
          typeId: row.typeId,
          detail: joinDetail([
            row.chargeTypeId === undefined ? undefined : typeName(row.chargeTypeId),
            t('fittings.stats.weaponVolley', { value: fmt0(row.volley) }),
            ...(row.range ? rangeLines(t, row.range.optimal, row.range.falloff) : []),
          ]),
        })),
        ...[...unloadedWeapons(fitting, hardpointKindOf)].map(([typeId, count]) => ({
          key: `unloaded-${typeId}`,
          count,
          typeId,
          detail: t('fittingShare.noAmmo'),
        })),
        ...stats.support.rows.map((row, index) => ({
          key: `support-${index}`,
          count: row.count,
          typeId: row.typeId,
          detail: joinDetail([
            row === lead?.supportRow ? undefined : supportAmountText(row, t),
            ...rangeLines(t, row.optimal, row.falloff),
          ]),
        })),
      ]
    : [];

  return (
    <div className="space-y-5">
      {lead && (
        <div>
          <p className={eyebrowClassName}>{lead.label}</p>
          <p className="text-3xl font-semibold tabular-nums">{lead.value}</p>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
        {figures.map(({ label, value }) => (
          <div key={label}>
            <dt className={eyebrowClassName}>{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {modules.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {modules.map(({ key, count, typeId, detail }) => (
            <li key={key} className="py-2">
              <p className="text-base font-semibold">
                {t('fittings.stats.weaponRow', { count, name: typeName(typeId) })}
              </p>
              <p className="text-sm text-text-dim tabular-nums">{detail}</p>
            </li>
          ))}
        </ul>
      )}
      {stats && modules.length <= MODULE_ROWS_BESIDE_RESISTS && (
        <ResistTable rows={resistRows(stats, [], '', t)} />
      )}
    </div>
  );
}
