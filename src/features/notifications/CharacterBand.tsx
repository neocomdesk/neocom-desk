import { Eyebrow } from '@/components/ui';

export function CharacterBand({ name, count }: { name: string; count: number }) {
  return (
    <Eyebrow as="h4" className="border-b border-line bg-panel-2 px-3.5 py-1.5">
      {name}
      {' · '}
      {count}
    </Eyebrow>
  );
}
