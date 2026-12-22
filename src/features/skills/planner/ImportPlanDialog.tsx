import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlanEntry } from '@/engine/types';
import { ImportClipboardDialog } from './ImportClipboardDialog';
import { appendImportedEntries } from './reorder';
import { usePlanEditorData } from './usePlanEditorData';

export function ImportPlanDialog({
  characterId,
  onImport,
  onClose,
}: {
  characterId: number;
  onImport: (entries: PlanEntry[]) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { catalog, trainedSkills } = usePlanEditorData(characterId);
  const applied = useRef(false);
  const closed = useRef(false);
  return (
    <ImportClipboardDialog
      onApply={(entries) => {
        if (applied.current || closed.current) return;
        applied.current = true;
        void onImport(appendImportedEntries([], entries)).catch(() => {
          applied.current = false;
        });
      }}
      onClose={() => {
        closed.current = true;
        onClose();
      }}
      nameFor={(typeID) =>
        catalog?.engineSkills.get(typeID)?.name ?? t('common.unknownType', { id: typeID })
      }
      trainedSkills={trainedSkills}
    />
  );
}
