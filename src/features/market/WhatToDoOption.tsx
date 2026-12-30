import { useState, type ReactNode } from 'react';
import { Disclosure } from '@/components/ui';

export interface LeaveProps {
  onNavigate: () => void;
  replace: boolean;
}

export function WhatToDoOption({
  label,
  headline,
  defaultOpen = false,
  children,
}: {
  label: string;
  headline?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Disclosure
      label={label}
      trailing={headline === undefined ? undefined : <span className="text-xs">{headline}</span>}
      expanded={open}
      onToggle={() => setOpen((value) => !value)}
    >
      <div className="space-y-2 px-2.5 py-2 text-xs">{children}</div>
    </Disclosure>
  );
}
