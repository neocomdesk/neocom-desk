import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SlideOver } from '@/components/ui';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { formatList } from '@/lib/listFormat';
import { withArticle } from '../article';
import { seedGoal } from '../goalsParam';
import type { PlanAdviceInput } from '../planAdvice/types';
import type { PlanAdvice } from '../planAdviceModel';
import { planetTypeName } from '../piText';
import { AddPlanetPanel } from './AddPlanetPanel';
import { AddProductDialog } from './AddProductDialog';
import { ChainPanel } from './ChainPanel';
import { CustomsPanel } from './CustomsPanel';
import { HowPanel } from './HowPanel';
import type { GoalEdits } from './MakeProduct';
import type { PlanOverlay, PlanPage } from './planPage';

export function PlanOverlays({
  overlay,
  onClose,
  advice,
  input,
  page,
  edits,
}: {
  overlay: PlanOverlay | null;
  onClose: () => void;
  advice: PlanAdvice | null;
  input: PlanAdviceInput | null;
  page: PlanPage;
  edits: GoalEdits;
}) {
  const { t } = useTranslation();
  const { names, snapshot } = page;
  const firstRate = useRef<HTMLInputElement>(null);
  if (overlay === null) return null;
  if (overlay.kind === 'product') {
    return (
      <AddProductDialog
        pi={snapshot.pi}
        taken={edits.goals.map((goal) => goal.typeId)}
        onClose={onClose}
        onPick={(typeId) => {
          edits.onGoalsChange(seedGoal(edits.goals, typeId));
          onClose();
        }}
      />
    );
  }
  const panel = ((): { key: string; title: string; subtitle?: string; body: ReactNode } => {
    switch (overlay.kind) {
      case 'chain':
        return {
          key: `chain-${overlay.typeId}`,
          title: names.type(overlay.typeId),
          body: <ChainPanel typeId={overlay.typeId} advice={advice} page={page} />,
        };
      case 'planet': {
        const own = [
          ...new Set<PlanetType>(snapshot.colonies.map((colony) => colony.planet_type)),
        ].map((type) => planetTypeName(t, type));
        return {
          key: `planet-${overlay.type}`,
          title: t('piPlan.page.add.title', {
            aType: withArticle(planetTypeName(t, overlay.type)),
          }),
          ...(own.length > 0
            ? {
                subtitle: t('piPlan.page.add.have', {
                  types: formatList(own.sort((a, b) => a.localeCompare(b))),
                }),
              }
            : {}),
          body: <AddPlanetPanel type={overlay.type} advice={advice} page={page} />,
        };
      }
      case 'how':
        return {
          key: `how-${overlay.recipe.typeId}`,
          title: t('piPlan.find.howLabel', { item: names.type(overlay.recipe.typeId) }),
          body: <HowPanel recipe={overlay.recipe} advice={advice} page={page} />,
        };
      case 'customs':
        return {
          key: 'customs',
          title: t('piPlan.page.customs.title'),
          body: (
            <CustomsPanel
              firstRateRef={firstRate}
              input={input}
              disabled={edits.disabled}
              onDisabledChange={edits.onDisabledChange}
              page={page}
            />
          ),
        };
    }
  })();
  return (
    <SlideOver
      open
      onClose={onClose}
      title={panel.title}
      subtitle={panel.subtitle}
      contentKey={panel.key}
      initialFocusRef={overlay.kind === 'customs' ? firstRate : undefined}
    >
      {panel.body}
    </SlideOver>
  );
}
