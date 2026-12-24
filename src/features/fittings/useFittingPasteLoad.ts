import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { FittingLoadState } from '@/lib/shortcuts';
import type { FittingWorkspace } from './useFittingWorkspace';

export function useFittingPasteLoad(loadFromInput: FittingWorkspace['loadFromInput']): void {
  const navigate = useNavigate();
  const location = useLocation();
  const handledLoadKey = useRef<string | null>(null);
  const place = `${location.pathname}?${new URLSearchParams(location.search).get('f') ?? ''}`;
  const placeRef = useRef<string | null>(null);
  useEffect(() => {
    placeRef.current = place;
    return () => {
      placeRef.current = null;
    };
  }, [place]);
  useEffect(() => {
    const text = (location.state as Partial<FittingLoadState> | null)?.fittingLoadText;
    if (!text || handledLoadKey.current === location.key) return;
    const key = location.key;
    handledLoadKey.current = key;
    void navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    void loadFromInput(text, {
      replaceEntry: true,
      stillWanted: () => handledLoadKey.current === key && placeRef.current === place,
    });
  }, [
    location.key,
    location.state,
    location.pathname,
    location.search,
    navigate,
    loadFromInput,
    place,
  ]);
}
