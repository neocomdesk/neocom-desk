import type { ReactNode } from 'react';
import { VisitorSignInCard } from '@/app/VisitorSignInCard';
import { Button, EmptyState, Panel, Spinner } from '@/components/ui';
import { EsiDidntAnswer } from '@/features/pi/EsiDidntAnswer';
import { PlanetImage } from '@/features/pi/PlanetImage';
import type { PiState } from './piRedesignOverlayState';

export function ColoniesFallback({
  state,
  onBuild,
  onRetry,
}: {
  state: Exclude<PiState, 'ready' | 'noPrices'>;
  onBuild: () => void;
  onRetry: () => void;
}): ReactNode {
  switch (state) {
    case 'loading':
      return <Spinner block="page" label="Loading" />;
    case 'loggedOut':
      return (
        <VisitorSignInCard>Log in to see your colonies, extractors and timers.</VisitorSignInCard>
      );
    case 'failed':
      return <EsiDidntAnswer onRetry={onRetry} />;
    case 'none':
      return (
        <Panel padded={false}>
          <EmptyState
            title="No colonies yet"
            hint="Once you set up a planet, this page tells you what stopped, what is full and when to log in next."
            icon={
              <span className="flex gap-2">
                <PlanetImage type="barren" size={40} />
                <PlanetImage type="lava" size={40} />
                <PlanetImage type="temperate" size={40} />
              </span>
            }
            action={
              <Button variant="primary" onClick={onBuild}>
                Find the best thing to build
              </Button>
            }
          />
        </Panel>
      );
  }
}

export function PlanFallback({
  state,
  onBuild,
  onRetry,
}: {
  state: Exclude<PiState, 'ready' | 'noPrices'>;
  onBuild: () => void;
  onRetry: () => void;
}) {
  if (state === 'failed' || state === 'loading') {
    return <ColoniesFallback state={state} onBuild={onBuild} onRetry={onRetry} />;
  }
  return (
    <Panel padded={false}>
      <EmptyState
        title="No colonies to plan with"
        hint={
          state === 'loggedOut'
            ? 'Log in to plan with your own planets, or see what is best to build on any planet.'
            : 'This plans over your own colonies, and this pilot has none.'
        }
        action={
          <Button variant="primary" onClick={onBuild}>
            See what is best to build
          </Button>
        }
      />
    </Panel>
  );
}
