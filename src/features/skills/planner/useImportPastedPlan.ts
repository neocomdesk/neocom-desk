import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { db } from '@/db';
import { isSyncConfigured } from '@/app/syncStatus';
import type { SkillPlanImportState } from '@/lib/shortcuts';
import { scheduleSync } from '@/sync';
import { newPlan } from './newPlan';

export function useImportPastedPlan(ownerId: number, remapCount: number) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const importText = (location.state as Partial<SkillPlanImportState> | null)?.skillPlanImportText;
  const importedText = useRef<string | null>(null);
  useEffect(() => {
    if (!importText) return;
    if (importedText.current === importText) return;
    importedText.current = importText;
    const plan = newPlan(ownerId, t('plans.newPlanName'), remapCount);
    void db.skillPlans
      .add(plan)
      .then(() => {
        if (isSyncConfigured()) scheduleSync(ownerId, { collections: ['plans'] });
        void navigate(`/skills/plans/${plan.id}`, {
          replace: true,
          state: { skillPlanImportText: importText } satisfies SkillPlanImportState,
        });
      })
      .catch(() => undefined);
  }, [ownerId, importText, remapCount, navigate, t]);
}
