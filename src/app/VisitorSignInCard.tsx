import { useState, type ReactNode } from 'react';
import { SignInCard } from '@/components/ui';
import { beginEveLogin } from './loginFlow';
import type { LoginSource } from './featureEvents';

export function VisitorSignInCard({
  children,
  className,
  source = 'sign_in_card',
}: {
  children: ReactNode;
  className?: string;
  source?: LoginSource;
}) {
  const [pending, setPending] = useState(false);
  return (
    <SignInCard
      className={className}
      pending={pending}
      onSignIn={() => {
        setPending(true);
        void beginEveLogin({ source }).catch(() => setPending(false));
      }}
    >
      {children}
    </SignInCard>
  );
}
