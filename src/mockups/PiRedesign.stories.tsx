import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ALL_RUNNING, ALT_COLONIES, COLONIES, type SampleColony } from './piRedesignFixtures';
import { EntityInfoRoute } from '@/features/entities';
import { PlaceInfoModal } from '@/features/entities/PlaceInfoModal';
import { ColoniesView } from './piRedesignColonies';
import { MapView } from './piRedesignMap';
import { Overlays } from './piRedesignOverlays';
import { ColoniesFallback } from './piRedesignStates';
import {
  OverlayContext,
  PricedContext,
  type Overlay,
  type PiState,
} from './piRedesignOverlayState';
import { NOTHING_OWNED, OwnershipContext, SAMPLE_OWNED } from './piRedesignPi';
import { PiPage, type PiTab } from './piRedesignParts';
import { PlanView, type PlanQuestion } from './piRedesignPlan';
import { COOLANT, useScenario } from './piRedesignScenario';

interface PrototypeProps {
  tab: PiTab;
  colonies?: readonly SampleColony[];
  withAlts?: boolean;
  openColony?: string;
  question?: PlanQuestion;
  openPlan?: boolean;
  mapView?: 'one' | 'all';
  planned?: boolean;
  feeds?: boolean;
  overlay?: Overlay;
  doneSteps?: readonly string[];
  planFor?: 'isk' | 'haul';
  state?: PiState;
}

const ROBOTICS = 9848;

function Prototype({
  tab,
  colonies = COLONIES,
  withAlts,
  openColony,
  question: initialQuestion = 'improve',
  openPlan,
  mapView,
  planned,
  feeds = true,
  overlay: initialOverlay,
  doneSteps,
  planFor,
  state: initialState = 'ready',
}: PrototypeProps) {
  const scenario = useScenario(planned);
  const [state, setState] = useState<PiState>(initialState);
  const readable = state === 'ready' || state === 'noPrices';
  const retry = () => setState('ready');
  const [question, setQuestion] = useState<PlanQuestion>(initialQuestion);
  const [product, setProduct] = useState(COOLANT);
  const [overlay, setOverlay] = useState<Overlay | null>(initialOverlay ?? null);
  const [extraGoals, setExtraGoals] = useState<readonly number[]>([]);
  const planProduct = (typeId: number, goTo: (tab: PiTab) => void) => {
    if (typeId !== COOLANT && typeId !== ROBOTICS && !extraGoals.includes(typeId)) {
      setExtraGoals([...extraGoals, typeId]);
    }
    setOverlay(null);
    setQuestion('product');
    goTo('plan');
  };
  return (
    <PricedContext value={state !== 'noPrices'}>
      <OwnershipContext value={readable ? SAMPLE_OWNED : NOTHING_OWNED}>
        <OverlayContext value={setOverlay}>
          <PiPage
            initialTab={tab}
            figures={(shown) =>
              readable ||
              shown === 'map' ||
              (shown === 'plan' && state !== 'failed' && question === 'new')
            }
            overlay={(goTo) => (
              <Overlays
                overlay={overlay}
                onClose={() => setOverlay(null)}
                actions={{
                  onMap: (typeId) => {
                    setProduct(typeId);
                    setOverlay(null);
                    goTo('map');
                  },
                  onPlanProduct: (typeId) => planProduct(typeId, goTo),
                }}
              />
            )}
            dueCount={readable ? colonies.filter((colony) => colony.group === 'now').length : 0}
            panels={(goTo) => ({
              colonies: !readable ? (
                <ColoniesFallback
                  state={state}
                  onBuild={() => {
                    setQuestion('new');
                    goTo('plan');
                  }}
                  onRetry={retry}
                />
              ) : (
                <ColoniesView
                  colonies={colonies}
                  altColonies={ALT_COLONIES}
                  initialAlts={withAlts}
                  initialOpen={openColony}
                  scenario={feeds ? scenario : null}
                  onPlan={() => {
                    setQuestion('improve');
                    goTo('plan');
                  }}
                  onMap={(typeId) => {
                    setProduct(typeId);
                    goTo('map');
                  }}
                />
              ),
              plan: (
                <PlanView
                  question={question}
                  onQuestion={setQuestion}
                  scenario={scenario}
                  initialOpen={openPlan}
                  initialDone={doneSteps}
                  initialGoal={planFor}
                  extraGoals={extraGoals}
                  onColonies={() => goTo('colonies')}
                  onPlanProduct={(typeId) => planProduct(typeId, goTo)}
                  state={state}
                  onRetry={retry}
                />
              ),
              map: (
                <MapView
                  key={String(readable)}
                  initialView={mapView}
                  scenario={scenario}
                  selectedId={product}
                  onSelect={setProduct}
                  onPlan={(typeId) => planProduct(typeId, goTo)}
                />
              ),
            })}
          />
        </OverlayContext>
        <EntityInfoRoute />
        <PlaceInfoModal />
      </OwnershipContext>
    </PricedContext>
  );
}

const meta = {
  title: 'mockups/PiRedesign',
  component: Prototype,
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen', shell: { path: '/planetary-industry/colonies' } },
} satisfies Meta<typeof Prototype>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Colonies: Story = { args: { tab: 'colonies' } };
export const ColonyOpen: Story = { args: { tab: 'colonies', openColony: 't1' } };
export const ColoniesAllRunning: Story = { args: { tab: 'colonies', colonies: ALL_RUNNING } };
export const ColoniesWithAlts: Story = {
  args: { tab: 'colonies', withAlts: true },
};
export const PlanImprove: Story = { args: { tab: 'plan' } };
export const PlanImproveOpen: Story = { args: { tab: 'plan', openPlan: true } };
export const PlanBestToBuild: Story = { args: { tab: 'plan', question: 'new', openPlan: true } };
export const PlanMakeProduct: Story = { args: { tab: 'plan', question: 'product' } };
export const PlanMakeProductPlanned: Story = {
  args: { tab: 'plan', question: 'product', planned: true },
};
export const ColoniesNoSupplyRun: Story = { args: { tab: 'colonies', feeds: false } };
export const Map: Story = { args: { tab: 'map' } };
export const MapWhole: Story = { args: { tab: 'map', mapView: 'all' } };
export const PlanImproveProgress: Story = {
  args: { tab: 'plan', openPlan: true, doneSteps: ['cc', 'rm', 'e1'] },
};
export const PlanLeastHauling: Story = { args: { tab: 'plan', planFor: 'haul' } };
export const PanelBiggerChain: Story = {
  args: { tab: 'plan', question: 'new', overlay: { kind: 'chain', typeId: 2361 } },
};
export const PanelAddPlanet: Story = {
  args: { tab: 'plan', question: 'new', overlay: { kind: 'planet', type: 'lava' } },
};
export const PanelAddPlanetNullsec: Story = {
  args: {
    tab: 'plan',
    question: 'new',
    overlay: {
      kind: 'planet',
      type: 'lava',
      near: { id: 30001984, name: 'EC-P8R', highsec: false },
    },
  },
};
export const PanelShowMeHow: Story = {
  args: { tab: 'plan', question: 'new', overlay: { kind: 'how', typeId: 3775 } },
};
export const PanelPlanetsAndCustoms: Story = {
  args: { tab: 'plan', question: 'product', overlay: { kind: 'customs' } },
};
export const PanelRichness: Story = {
  args: { tab: 'colonies', openColony: 't1', overlay: { kind: 'richness', colonyId: 't1' } },
};
export const PanelNewToPi: Story = { args: { tab: 'colonies', overlay: { kind: 'explainer' } } };
export const DialogAddProduct: Story = {
  args: { tab: 'plan', question: 'product', overlay: { kind: 'product' } },
};
export const PanelShowMeHowOwnLayout: Story = {
  args: { tab: 'plan', question: 'new', overlay: { kind: 'how', typeId: 2399 } },
};
export const StateNoColonies: Story = { args: { tab: 'colonies', state: 'none' } };
export const StateNoColoniesPlan: Story = { args: { tab: 'plan', state: 'none' } };
export const StateLoggedOut: Story = { args: { tab: 'colonies', state: 'loggedOut' } };
export const StateNotRead: Story = { args: { tab: 'colonies', state: 'failed' } };
export const StateNoPrices: Story = { args: { tab: 'colonies', state: 'noPrices' } };
export const StateNoPricesMap: Story = { args: { tab: 'map', state: 'noPrices' } };
export const StateNoPricesPlan: Story = {
  args: { tab: 'plan', question: 'product', state: 'noPrices' },
};
export const StateNoColoniesMap: Story = { args: { tab: 'map', state: 'none' } };
export const StateLoading: Story = { args: { tab: 'colonies', state: 'loading' } };
