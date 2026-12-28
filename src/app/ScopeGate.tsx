import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { PERMISSIONS, type ScopeGroup } from '@/esi/registry';
import { permissionsForScopes } from './missingPermissions';
import { useReauthSlot } from './reauthSlots';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useViewedCharacterId } from '@/features/character/viewedCharacter';
import { ReauthBanner } from '@/components/ui';
import { pageTitleFor } from './documentTitle';
import { beginEveLogin } from './loginFlow';
import { useGrantedScopes } from './useGrantedScopes';
import {
  isGatedRoute,
  missingScopesForRoute,
  permissionsForRoute,
  SCOPE_FREE_PATHS,
  type AppRoutePath,
} from './routeScopes';

interface ScopeGateProps {
  path: AppRoutePath;
  children: ReactNode;
}

export function ScopeGate({ path, children }: ScopeGateProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const gated = isGatedRoute(path) && !SCOPE_FREE_PATHS.includes(pathname);
  const granted = useGrantedScopes();
  const viewingOther = useViewedCharacterId() !== undefined && path === '/assets';
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);

  if (!gated || granted === undefined || viewingOther || activeCharacterId === null) {
    return <>{children}</>;
  }
  const missingScopes = missingScopesForRoute(path, granted);
  if (missingScopes.length === 0) return <>{children}</>;

  return (
    <>
      <h1 className="sr-only">{pageTitleFor(path, t)}</h1>
      <LockedRouteBanner
        path={path}
        characterId={activeCharacterId}
        missing={permissionsForScopes(missingScopes)}
      />
    </>
  );
}

function LockedRouteBanner({
  path,
  characterId,
  missing,
}: {
  path: AppRoutePath;
  characterId: number;
  missing: readonly ScopeGroup[];
}) {
  const { t } = useTranslation();
  useReauthSlot(characterId, 'page', []);
  const read = useLiveQuery(
    async () => ({ characterId, name: (await db.characters.get(characterId))?.name }),
    [characterId]
  );
  if (read?.characterId !== characterId) return null;
  const character = read.name ?? t('reauth.unknownCharacter');
  return (
    <ReauthBanner
      cause={missing.length > 0 ? 'missing_permission' : 'expired_login'}
      title={
        missing.length > 0
          ? t('reauth.missingTitle', {
              character,
              permissions: missing.map((group) => t(PERMISSIONS[group].labelKey)).join(', '),
            })
          : t('reauth.loginTitle', { character })
      }
      actionLabel={missing.length > 0 ? t('reauth.grantAction') : t('reauth.loginAction')}
      onLogin={() =>
        void beginEveLogin({ source: 'locked_page', groups: permissionsForRoute(path) })
      }
      soleAction
    />
  );
}
