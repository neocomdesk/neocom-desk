import { useTranslation } from 'react-i18next';
import { Pill, type PillTone } from '@/components/ui/Pill';
import { InfoTooltip } from '@/components/ui/Tooltip';
import type { FleetSignUp } from '@/engine/fleets/types';
import type { OwnReadiness } from './useOwnReadiness';

const TONE: Record<OwnReadiness['state'], PillTone> = {
  ready: 'success',
  notReady: 'warning',
  unknown: 'neutral',
};

export function ReadinessMark({
  signUp,
  own,
}: {
  signUp: FleetSignUp;
  own: OwnReadiness | undefined;
}) {
  const { t } = useTranslation();
  if (!own && signUp.skills === null) {
    return <Pill>{t('fleets.readiness.state.notShared')}</Pill>;
  }
  const shared = signUp.readiness;
  const state = own?.state ?? (shared ? (shared.ready ? 'ready' : 'notReady') : 'unknown');
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <Pill tone={TONE[state]}>{t(`fleets.readiness.state.${state}`)}</Pill>
      <InfoTooltip
        glyph="info"
        label={t('fleets.readiness.disclaimerLabel')}
        content={t('fleets.readiness.disclaimer')}
      />
      {own?.placeName && (
        <span className="text-xs text-text-dim [overflow-wrap:anywhere]">{own.placeName}</span>
      )}
    </span>
  );
}
