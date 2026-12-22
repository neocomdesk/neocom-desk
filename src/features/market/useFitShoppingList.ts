import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  fittingDemand,
  fittingShoppingText,
  parseHullCount,
} from '@/engine/market/appraisalFittings';
import { decodeFittingShare } from '@/engine/fittings/fittingShare';
import { shareToFitting } from '@/engine/fittings/shareMapper';
import type { Fitting } from '@/engine/fittings/types';
import { savedRows, useSavedFittings, type SavedRow } from '@/features/fittings/useLibraryFittings';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { typeNameOr } from '@/lib/typeNameOr';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { loadTypes } from '@/sde/loadSde';
import { useAppraisalFitPicks, type AppraisalFitPick } from './appraisalFitPicks';

export interface FitPickRow extends AppraisalFitPick {
  hull: string | null;
  countText: string;
  invalid: boolean;
  missing: boolean;
}

export interface FitShoppingList {
  ready: boolean;
  library: readonly SavedRow[];
  rows: readonly FitPickRow[];
  hulls: number;
  fits: number;
  text: string;
  unreadable: boolean;
  tooMany: boolean;
  add: (row: SavedRow) => void;
  setCount: (id: string, text: string) => void;
  remove: (id: string) => void;
  clear: () => void;
}

const NO_PICKS: readonly AppraisalFitPick[] = [];

export function useFitShoppingList(characterId: number | null): FitShoppingList {
  const { t } = useTranslation();
  const { records, hulls: hullNames } = useSavedFittings(characterId);
  const stored = useAppraisalFitPicks((state) => state.value);
  const setStored = useAppraisalFitPicks((state) => state.setValue);
  const hydrated = useHydratedStore(useAppraisalFitPicks);
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  const picks = (characterId !== null && stored[characterId]) || NO_PICKS;
  const ready = hydrated && records !== undefined;

  const byId = new Map(records?.map((record) => [record.id, record]));
  const rows: FitPickRow[] = picks.map((pick) => {
    const record = byId.get(pick.id);
    const countText = drafts[pick.id] ?? String(pick.count);
    return {
      id: pick.id,
      name: record?.name ?? pick.name,
      count: pick.count,
      hull: hullNames.get(pick.id) ?? null,
      countText,
      invalid: parseHullCount(countText) === null,
      missing: ready && record === undefined,
    };
  });

  const selected = picks.flatMap((pick) => {
    const record = byId.get(pick.id);
    return record && pick.count > 0 ? [{ code: record.code, name: record.name, pick }] : [];
  });
  const key = selected.map(({ code, pick }) => `${code}*${pick.count}`).join('|');
  const load = useCallback(async () => {
    const types = await loadTypes();
    const fits: { fitting: Fitting; hulls: number }[] = [];
    for (const { code, name, pick } of selected) {
      const decoded = await decodeFittingShare(code);
      if (!decoded.ok) return { text: '', unreadable: true, tooMany: false };
      fits.push({ fitting: shareToFitting(decoded.value, name), hulls: pick.count });
    }
    const demand = fittingDemand(fits);
    if (demand === null) return { text: '', unreadable: false, tooMany: true };
    const nameFor = (typeId: number) => typeNameOr(t, types[String(typeId)]?.name, typeId);
    return { text: fittingShoppingText(demand, nameFor), unreadable: false, tooMany: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` covers everything `selected` holds
  }, [key, t]);
  const resolved = useKeyedLoad(ready && selected.length > 0 ? key : null, load);

  const write = useCallback(
    (next: (current: readonly AppraisalFitPick[]) => readonly AppraisalFitPick[]) => {
      if (characterId === null) return;
      const all = useAppraisalFitPicks.getState().value;
      void setStored({ ...all, [characterId]: next(all[characterId] ?? NO_PICKS) });
    },
    [characterId, setStored]
  );
  const dropDraft = (id: string) =>
    setDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== id))
    );

  const counted = rows.filter((row) => !row.missing && !row.invalid && row.count > 0);
  return {
    ready,
    library: savedRows(records, hullNames),
    rows,
    hulls: counted.reduce((sum, row) => sum + row.count, 0),
    fits: counted.length,
    text: resolved.data?.text ?? '',
    unreadable: resolved.data?.unreadable ?? false,
    tooMany: resolved.data?.tooMany ?? false,
    add: (row) => {
      dropDraft(row.id);
      write((current) =>
        current.some((pick) => pick.id === row.id)
          ? current.map((pick) =>
              pick.id === row.id && Number.isSafeInteger(pick.count + 1)
                ? { ...pick, count: pick.count + 1 }
                : pick
            )
          : [...current, { id: row.id, name: row.name, count: 1 }]
      );
    },
    setCount: (id, text) => {
      const count = parseHullCount(text);
      if (count === null) {
        setDrafts((current) => ({ ...current, [id]: text }));
        return;
      }
      dropDraft(id);
      write((current) => current.map((pick) => (pick.id === id ? { ...pick, count } : pick)));
    },
    remove: (id) => {
      dropDraft(id);
      write((current) => current.filter((pick) => pick.id !== id));
    },
    clear: () => {
      setDrafts({});
      write(() => []);
    },
  };
}
