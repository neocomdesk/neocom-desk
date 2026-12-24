import { TypeIcon } from '@/components/ui';
import { ItemInfoLink } from '@/features/entities';

export function ShipCell({ typeId, name }: { typeId: number; name: string }) {
  return (
    <span className="flex items-center gap-2">
      <TypeIcon
        typeId={typeId}
        size={32}
        width={20}
        height={20}
        className="rounded-xs border border-line"
      />
      <ItemInfoLink typeId={typeId}>{name}</ItemInfoLink>
    </span>
  );
}
