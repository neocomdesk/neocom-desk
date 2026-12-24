import { useState, type ReactNode } from 'react';
import { Disclosure } from '@/components/ui/Disclosure';

export function InfoFold({
  title,
  summary,
  keepSummary = false,
  openByDefault = false,
  children,
}: {
  title: string;
  summary?: ReactNode;
  keepSummary?: boolean;
  openByDefault?: boolean;
  children: ReactNode;
}) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const expanded = chosen ?? openByDefault;
  return (
    <Disclosure
      heading
      label={title}
      trailing={expanded && !keepSummary ? undefined : summary}
      expanded={expanded}
      onToggle={() => setChosen(!expanded)}
      className="rounded-xs border border-line"
    >
      <div className="bg-panel p-3">{children}</div>
    </Disclosure>
  );
}
