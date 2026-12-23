import { useTranslation } from 'react-i18next';
import { Pill, type PillTone } from '@/components/ui/Pill';
import { Spinner } from '@/components/ui';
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
  checking,
}: {
  checking: boolean;
  signUp: FleetSignUp;
  own: OwnReadiness | undefined;
}) {
  const { t } = useTranslation();
  if (checking) return <Spinner size="sm" label={t('common.loading')} showLabel />;
  if (!own && signUp.skills === null) {
    return <Pill>{t('fleets.readiness.state.notShared')}</Pill>;
  }
  const shared = signUp.readiness;
  const state = own?.state ?? (shared ? (shared.ready ? 'ready' : 'notReady') : 'unknown');
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Pill tone={TONE[state]}>{t(`fleets.readiness.state.${state}`)}</Pill>
        <InfoTooltip
          glyph="info"
          label={t('fleets.readiness.disclaimerLabel')}
          content={[
            own?.problem && t(`fleets.readiness.problem.${own.problem}`),
            t('fleets.readiness.disclaimer'),
          ]
            .filter(Boolean)
            .join(' ')}
        />
      </span>
      {own?.placeName && (
        <span className="text-xs text-text-dim [overflow-wrap:anywhere]">{own.placeName}</span>
      )}
    </span>
  );
}
