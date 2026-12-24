import type { PickerPlan } from '../fitPicker/FitDetail';
import { AddFromModal } from '../fitPicker/AddFromModal';
import { MilestoneModal } from '../MilestoneModal';
import type { useMilestones } from '../useMilestones';

export function PlanMilestoneDialogs({
  milestones,
  characterId,
  picker,
}: {
  characterId: number;
  picker: PickerPlan;
  milestones: ReturnType<typeof useMilestones>;
}) {
  const {
    milestoneModal,
    setMilestoneModal,
    addFromOpen,
    setAddFromOpen,
    addFromPicker,
    submitMilestoneModal,
  } = milestones;
  return (
    <>
      {addFromOpen && (
        <AddFromModal
          characterId={characterId}
          plan={picker}
          onClose={() => setAddFromOpen(false)}
          onAdd={addFromPicker}
        />
      )}
      <MilestoneModal
        open={milestoneModal !== null}
        initialName={milestoneModal?.mode === 'rename' ? milestoneModal.currentName : undefined}
        onClose={() => setMilestoneModal(null)}
        onSave={submitMilestoneModal}
      />
    </>
  );
}
