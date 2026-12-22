import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Disclosure } from '@/components/ui';
import { missileBreakdown, type AppliedDpsInputs } from '@/engine/fittings/appliedDps';
import type { TargetProfile } from '@/engine/fittings/targetProfile';
import { fixed0, fixed1 } from '@/lib/fixedFormat';
import { kmValue } from './rangeText';
import { Facts, StatNote } from './StatFacts';

export function MissileExplainer({
  applied,
  target,
  distance,
}: {
  applied: AppliedDpsInputs;
  target: TargetProfile;
  distance: number;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const groups = missileBreakdown(applied, target, distance);
  if (groups.length === 0) return null;
  return (
    <Disclosure
      label={t('fittings.appliedDps.missile.title')}
      expanded={expanded}
      onToggle={() => setExpanded((open) => !open)}
      className="rounded-xs border border-line"
    >
      <div className="px-2.5 py-2">
        <StatNote>
          {t('fittings.appliedDps.missile.target', {
            km: kmValue(distance),
            signature: fixed0(target.signatureRadius),
            speed: fixed0(target.velocity),
          })}
        </StatNote>
      </div>
      {groups.map((group, i) => (
        <div key={i} className="space-y-1.5 px-2.5 py-2">
          <p className="text-xs">
            {t(`fittings.appliedDps.missile.limit.${group.limit}`, { km: kmValue(group.range) })}
          </p>
          <Facts
            items={[
              { label: t('fittings.appliedDps.missile.raw'), value: fixed1(group.raw) },
              { label: t('fittings.appliedDps.missile.applied'), value: fixed1(group.applied) },
              {
                label: t('fittings.appliedDps.missile.afterResists'),
                value: fixed1(group.afterResists),
              },
              {
                label: t('fittings.appliedDps.missile.range'),
                value: t('fittings.appliedDps.km', { value: kmValue(group.range) }),
              },
              {
                label: t('fittings.appliedDps.missile.explosionRadius'),
                value: t('fittings.stats.unit.metres', { value: fixed0(group.explosionRadius) }),
              },
              {
                label: t('fittings.appliedDps.missile.explosionVelocity'),
                value: t('fittings.appliedDps.speed', { value: fixed0(group.explosionVelocity) }),
              },
            ]}
          />
        </div>
      ))}
    </Disclosure>
  );
}
