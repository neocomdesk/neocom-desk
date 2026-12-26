import { createLocalSetting } from '@/lib/useLocalSetting';

export type TypedLp = Readonly<Record<string, number>>;

export const TYPED_LP_SETTING_KEY = 'loyaltyStoreTypedLp';

export function parseTypedLp(raw: unknown): TypedLp | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  return Object.fromEntries(
    Object.entries(raw).filter(
      (entry): entry is [string, number] => Number.isSafeInteger(entry[1]) && entry[1] > 0
    )
  );
}

export function typedLpKey(characterId: number | null, corporationId: number): string {
  return `${characterId ?? 'visitor'}:${corporationId}`;
}

export function withTypedLp(stored: TypedLp, key: string, lp: number | null): TypedLp {
  const next = { ...stored };
  if (lp === null || lp <= 0) delete next[key];
  else next[key] = lp;
  return next;
}

export const useTypedLp = createLocalSetting<TypedLp>({
  key: TYPED_LP_SETTING_KEY,
  defaultValue: {},
  parse: parseTypedLp,
});
