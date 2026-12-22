import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlanEntry } from '@/engine/types';
import { ImportClipboardDialog } from './ImportClipboardDialog';
import { appendImport } from './skillPlanEdit';
import { usePlanEditorData } from './usePlanEditorData';

export function ImportPlanDialog({
  characterId,
  onImport,
  onClose,
}: {
  characterId: number;
  onImport: (entries: PlanEntry[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { catalog, trainedSkills } = usePlanEditorData(characterId);
  const applied = useRef(false);
  return (
    <ImportClipboardDialog
      onApply={(entries) => {
        if (applied.current) return;
        applied.current = true;
        onImport(appendImport({ entries: [] }, entries).entries ?? []);
      }}
      onClose={onClose}
      nameFor={(typeID) =>
        catalog?.engineSkills.get(typeID)?.name ?? t('common.unknownType', { id: typeID })
      }
      trainedSkills={trainedSkills}
    />
  );
}
