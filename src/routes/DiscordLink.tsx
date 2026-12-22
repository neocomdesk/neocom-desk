import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { beginAddCharacterLogin } from '@/app/loginFlow';
import { useMarkPublicRouteRendered } from '@/app/routeFocus';
import { setLoginReturnTo } from '@/auth/loginReturnTo';
import { db } from '@/db';
import { DiscordLinkPage } from '@/features/discord/DiscordLinkPage';
import { VettingPublicFrame } from '@/features/corp/vetting/VettingPublicFrame';

export function DiscordLink() {
  useMarkPublicRouteRendered();
  const { token = '' } = useParams();
  const [signingIn, setSigningIn] = useState(false);
  const characters = useLiveQuery(async () =>
    (await db.characters.toArray())
      .sort((a, b) => a.addedAt - b.addedAt)
      .map(({ characterId, name }) => ({ characterId, name }))
  );

  function signIn() {
    setSigningIn(true);
    setLoginReturnTo(`/discord/link/${token}`);
    void beginAddCharacterLogin('invite_page').catch(() => setSigningIn(false));
  }

  return (
    <VettingPublicFrame>
      <DiscordLinkPage
        token={token}
        characters={characters}
        signingIn={signingIn}
        onSignIn={signIn}
      />
    </VettingPublicFrame>
  );
}
