import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { SupportKind, SupportRow } from '@/engine/fittings/support';
import type { FittingStats } from '@/engine/fittings/types';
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

const LEAD_SUPPORT_KINDS: readonly SupportKind[] = [
  'remoteShield',
  'remoteArmor',
  'remoteHull',
  'capTransfer',
  'neutralizer',
  'nosferatu',
];

const MAX_MODULE_ROWS = 4;
const MODULE_ROWS_BESIDE_RESISTS = 2;

interface ModuleLine {
  key: string;
  count: number;
  typeId: number;
  detail: ReactNode;
}

interface Lead {
  label: string;
  value: string;
  supportRows: readonly SupportRow[];
}

function leadOf({ offense, support }: FittingStats, t: Translate): Lead | null {
  if (offense.dps > 0 || offense.chargelessWeaponCount > 0) {
    return {
      label: t('fittings.stats.section.offense'),
      value: offense.dps > 0 ? t('fittings.stats.weaponDps', { value: fmt0(offense.dps) }) : '—',
      supportRows: [],
    };
  }
  for (const kind of LEAD_SUPPORT_KINDS) {
    const supportRows = support.rows.filter((row) => row.kind === kind);
    if (supportRows.length === 0) continue;
    const amount = supportRows.reduce((total, row) => total + row.amount, 0);
    return {
      label: t('fittings.stats.section.support'),
      value: supportAmountText({ ...supportRows[0], amount }, t),
      supportRows,
    };
  }
  return null;
}

export function FittingStreamSummary({
  stats,
  price,
  typeName,
}: {
  stats: FittingStats | null;
  price: Appraisal | null;
  typeName: (typeId: number) => string;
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
    if (stats.navigation.maxVelocity > 0) {
      figures.push({
        label: t('fittings.compare.headToHead.maxVelocity'),
        value: t('fittings.stats.maxVelocityMeta', { value: fmt0(stats.navigation.maxVelocity) }),
      });
    }
  }
  if (price && price.totals.sell > 0) {
    figures.push({
      label: t('fittings.compare.headToHead.priceSell'),
      value: <IskLabel value={price.totals.sell} />,
    });
  }

  const leadRows = lead?.supportRows ?? [];
  const supportRows = stats
    ? [...leadRows, ...stats.support.rows.filter((row) => !leadRows.includes(row))]
    : [];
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
        ...[...(stats.offense.chargelessWeapons ?? [])].map(([typeId, count]) => ({
          key: `unloaded-${typeId}`,
          count,
          typeId,
          detail: t('fittingShare.noAmmo'),
        })),
        ...supportRows.map((row, index) => ({
          key: `support-${index}`,
          count: row.count,
          typeId: row.typeId,
          detail: joinDetail([
            leadRows.length === 1 && row === leadRows[0] ? undefined : supportAmountText(row, t),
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
          {modules.slice(0, MAX_MODULE_ROWS).map(({ key, count, typeId, detail }) => (
            <li key={key} className="py-2">
              <p className="text-base font-semibold">
                {t('fittings.stats.weaponRow', { count, name: typeName(typeId) })}
              </p>
              <p className="text-sm text-text-dim tabular-nums">{detail}</p>
            </li>
          ))}
          {modules.length > MAX_MODULE_ROWS && (
            <li className="py-2 text-sm text-text-dim">
              {t('fittings.makeItFit.moreStats', { count: modules.length - MAX_MODULE_ROWS })}
            </li>
          )}
        </ul>
      )}
      {stats && modules.length <= MODULE_ROWS_BESIDE_RESISTS && (
        <ResistTable rows={resistRows(stats, [], '', t)} />
      )}
    </div>
  );
}
