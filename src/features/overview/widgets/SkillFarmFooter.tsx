import type { SyntheticEvent } from 'react';
import { SkillFarmButton } from '@/features/character/SkillFarmButton';

function keepDialogEvents(event: SyntheticEvent) {
  if (event.target instanceof Element && event.target.closest('dialog')) event.stopPropagation();
}

export function SkillFarmFooter({ characterId }: { characterId?: number }) {
  return (
    <div
      data-card-click-ignore
      onContextMenu={keepDialogEvents}
      onPointerDown={keepDialogEvents}
      className="flex px-3 pb-3"
    >
      <SkillFarmButton characterId={characterId} />
    </div>
  );
}
