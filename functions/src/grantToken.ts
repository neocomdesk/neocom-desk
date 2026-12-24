import type { DocumentReference, Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import {
  assertOwnToken,
  fail,
  signedInCharacter,
  verifyAccessToken,
  type Caller,
} from './actorAuth.js';
import { SsoRefreshError, type RefreshedTokens } from './alertGrant.js';
import { decryptRefreshToken, rotateStoredToken, type TokenPurpose } from './alertGrantCrypto.js';
import { sleep } from './sleep.js';
import type { EveTokenClaims } from './verifyEveToken.js';

export interface StoredGrantToken {
  corporationId: number;
  characterId: number;
  encryptedRefreshToken: string;
  clientId: string;
}

export interface GrantTokenDeps {
  db: Firestore;
  key: () => Buffer;
  verify: (accessToken: string) => Promise<EveTokenClaims>;
  refresh: (clientId: string, refreshToken: string) => Promise<RefreshedTokens>;
  revoke: (clientId: string, refreshToken: string) => Promise<void>;
  invalidGrantRecheckMs?: number;
  log: (message: string, data?: Record<string, unknown>) => void;
}

export interface GrantTarget {
  ref: DocumentReference;
  purpose: TokenPurpose;
  label: string;
  kind: string;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'unknown');
const kindOf = (grant: StoredGrantToken, target: GrantTarget) => ({
  corporationId: grant.corporationId,
  kind: target.kind,
});

export async function redeemGrantTokens(
  deps: GrantTokenDeps,
  caller: Caller,
  input: { accessToken: string; refreshToken: string },
  options: { scopes: readonly string[]; label: string; wrongScopes: string }
): Promise<{ claims: EveTokenClaims; refreshed: RefreshedTokens }> {
  const { scopes, label, wrongScopes } = options;
  const verify = async (accessToken: string) => {
    const claims = await verifyAccessToken(deps.verify, accessToken, {
      onReject: (err) => deps.log(`${label} access token rejected`, { error: errorText(err) }),
    });
    if (claims.scopes.length !== scopes.length || !scopes.every((s) => claims.scopes.includes(s))) {
      fail('permission-denied', wrongScopes, 'wrong-scopes');
    }
    return claims;
  };
  const callerId = signedInCharacter(caller);
  const supplied = await verify(input.accessToken);
  assertOwnToken(caller, callerId, supplied);
  let refreshed: RefreshedTokens;
  try {
    refreshed = await deps.refresh(supplied.clientId, input.refreshToken);
  } catch (err) {
    deps.log(`${label} refresh token rejected`, { error: errorText(err) });
    throw new HttpsError('unauthenticated', 'EVE refresh token rejected');
  }
  const claims = await verify(refreshed.accessToken);
  if (claims.characterId !== supplied.characterId) {
    fail('permission-denied', 'Refresh token belongs to another Character', 'token-mismatch');
  }
  return { claims, refreshed };
}

async function revokeLogged(
  deps: GrantTokenDeps,
  target: GrantTarget,
  grant: StoredGrantToken,
  token: () => string,
  keepToken?: string
): Promise<boolean> {
  try {
    const value = token();
    if (value !== keepToken) await deps.revoke(grant.clientId, value);
    return true;
  } catch (err) {
    deps.log(`${target.label} token revoke failed`, {
      corporationId: grant.corporationId,
      error: errorText(err),
    });
    return false;
  }
}

export function revokeStoredToken(
  deps: GrantTokenDeps,
  target: GrantTarget,
  grant: StoredGrantToken,
  keepToken?: string
): Promise<boolean> {
  return revokeLogged(
    deps,
    target,
    grant,
    () =>
      decryptRefreshToken(
        grant.encryptedRefreshToken,
        grant.characterId,
        deps.key(),
        target.purpose
      ),
    keepToken
  );
}

const RECHECK_LOOKS = 3;

export type RefreshOutcome<G> =
  | { kind: 'ok'; accessToken: string; grant: G }
  | { kind: 'dead'; grant: G }
  | { kind: 'unreadable'; grant: G }
  | { kind: 'skip' };

export async function refreshStoredToken<G extends StoredGrantToken>(
  deps: GrantTokenDeps,
  target: GrantTarget,
  grant: G,
  rechecked = false
): Promise<RefreshOutcome<G>> {
  const key = deps.key();
  const { ref, purpose } = target;
  let current: string;
  try {
    current = decryptRefreshToken(grant.encryptedRefreshToken, grant.characterId, key, purpose);
  } catch {
    return { kind: 'unreadable', grant };
  }
  let tokens: RefreshedTokens;
  try {
    tokens = await deps.refresh(grant.clientId, current);
  } catch (err) {
    if (!(err instanceof SsoRefreshError && err.invalidGrant)) throw err;
    for (let look = 0; !rechecked && look < RECHECK_LOOKS; look += 1) {
      await sleep(deps.invalidGrantRecheckMs ?? 1000);
      const latest = (await ref.get()).data() as G | undefined;
      if (!latest?.encryptedRefreshToken) break;
      if (latest.encryptedRefreshToken !== grant.encryptedRefreshToken) {
        deps.log(
          'SSO refusal followed a rotation: retrying with the newer token',
          kindOf(grant, target)
        );
        return refreshStoredToken(deps, target, latest, true);
      }
    }
    deps.log('SSO refused a stored token', {
      ...kindOf(grant, target),
      ssoStatus: err.status,
      ...(err.description !== undefined ? { ssoDescription: err.description } : {}),
    });
    return { kind: 'dead', grant };
  }
  const rotated = rotateStoredToken(
    grant.encryptedRefreshToken,
    tokens.refreshToken,
    grant.characterId,
    key,
    purpose
  );
  if (rotated === null) return { kind: 'ok', accessToken: tokens.accessToken, grant };
  const written = await deps.db.runTransaction(async (tx) => {
    const latest = (await tx.get(ref)).data() as G | undefined;
    if (latest?.encryptedRefreshToken !== grant.encryptedRefreshToken) return latest ?? null;
    tx.update(ref, { encryptedRefreshToken: rotated });
    return true;
  });
  if (written === true) {
    return {
      kind: 'ok',
      accessToken: tokens.accessToken,
      grant: { ...grant, encryptedRefreshToken: rotated },
    };
  }
  let held: string | undefined;
  try {
    if (written) {
      held = decryptRefreshToken(written.encryptedRefreshToken, written.characterId, key, purpose);
    }
  } catch {
    held = undefined;
  }
  await revokeLogged(deps, target, grant, () => tokens.refreshToken, held);
  return { kind: 'skip' };
}
