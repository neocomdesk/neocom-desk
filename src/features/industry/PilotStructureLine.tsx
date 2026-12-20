import { shortStructureName } from '@/features/corp/structures/structureRows';
import { UnknownTaxMark } from './UnknownTaxMark';

export function PilotStructureLine({ name }: { name: string }) {
  return (
    <span className="flex items-start gap-1 text-text-dim">
      <span className="min-w-0 break-words">{shortStructureName(name)}</span>
      <UnknownTaxMark />
    </span>
  );
}
