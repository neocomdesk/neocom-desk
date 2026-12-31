import { GlyphMark } from '@/components/ui/GlyphMark';
import * as Icon from '@/components/ui/icons';

export function ColonyMadeMark({ text }: { text: string | null }) {
  if (text === null) return null;
  return <GlyphMark icon={Icon.Planetary} label={text} className="text-text-dim" />;
}
