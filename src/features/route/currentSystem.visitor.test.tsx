import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { usePickedSystems, useCurrentSystem } from './currentSystem';

const JITA = 30000142;
const AMARR = 30002187;
const { hydrate } = usePickedSystems.getState();
const { hydrate: hydrateCharacter } = useActiveCharacter.getState();

describe('useCurrentSystem as a Visitor', () => {
  beforeEach(async () => {
    await usePickedSystems.getState().setValue({});
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  });

  it('names no source until the stored picks are read', () => {
    usePickedSystems.setState({ hydrated: false, hydrate: async () => {} });
    const { result } = renderHook(() => useCurrentSystem());
    expect(result.current.systemId).toBe(JITA);
    expect(result.current.source).toBeNull();
    usePickedSystems.setState({ hydrated: true, hydrate });
  });

  it('claims no default until the active Character is known', () => {
    usePickedSystems.setState({ hydrated: true });
    useActiveCharacter.setState({ hydrated: false, hydrate: async () => {} });
    const { result } = renderHook(() => useCurrentSystem());
    expect(result.current.source).toBeNull();
    expect(result.current.loaded).toBe(false);
    useActiveCharacter.setState({ hydrated: true, hydrate: hydrateCharacter });
  });

  it('defaults to Jita with no Character, keeps a picked start, and clears it back to Jita', async () => {
    const { result } = renderHook(() => useCurrentSystem());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.systemId).toBe(JITA);
    expect(result.current.source).toBe('default');

    act(() => result.current.pick(JITA));
    await waitFor(() => expect(result.current.source).toBe('picked'));

    act(() => result.current.pick(AMARR));
    await waitFor(() => expect(result.current.systemId).toBe(AMARR));
    expect(result.current.source).toBe('picked');

    act(() => result.current.clearPick());
    await waitFor(() => expect(result.current.systemId).toBe(JITA));
    expect(result.current.source).toBe('default');
  });
});
