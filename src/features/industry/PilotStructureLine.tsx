import { shortStructureName } from '@/features/corp/structures/structureRows';
import { UnknownTaxMark } from './UnknownTaxMark';

export function PilotStructureLine({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-1 text-text-dim">
      <span className="truncate">{shortStructureName(name)}</span>
      <UnknownTaxMark />
    </span>
  );
}
