import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';
import { EmptyState, Spinner } from '@/components/ui';
import { useRetryFocus } from '@/lib/useRetryFocus';
import { EsiDidntAnswer } from '../EsiDidntAnswer';
import { parsePiPlanet, piColoniesPlanetHref } from '../piPlanLink';
import { PricesUnavailable } from '../PricesUnavailable';
import { MapPage } from './MapPage';
import { useMapAdvice } from './useMapAdvice';

export function PiMapTab({ characterId }: { characterId: number }) {
  const { search } = useLocation();
  if (parsePiPlanet(search) !== null) {
    return <Navigate to={piColoniesPlanetHref(search)} replace />;
  }
  return <MapContent characterId={characterId} />;
}

function MapContent({ characterId }: { characterId: number }) {
  const { t } = useTranslation();
  const state = useMapAdvice(characterId);
  const esi = state.status === 'ready' ? state.esiFailed : null;
  const [resultRef, armRetryFocus] = useRetryFocus(
    state.status !== 'ready' ? 'busy' : esi ? (esi.retrying ? 'busy' : 'failed') : 'ok',
    characterId
  );

  if (state.status === 'failed') {
    return <EmptyState title={t('piPlan.loadFailedTitle')} hint={t('piPlan.loadFailedHint')} />;
  }
  if (state.status === 'loading') {
    return (
      <div className="flex justify-center py-16">
        <Spinner label={t('common.loading')} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {state.pricesFailed && <PricesUnavailable />}
      {esi && (
        <EsiDidntAnswer
          retrying={esi.retrying}
          onRetry={() => {
            armRetryFocus();
            esi.retry();
          }}
        />
      )}
      <div ref={resultRef} tabIndex={-1} className="space-y-3 outline-none">
        <MapPage state={state} />
      </div>
    </div>
  );
}
