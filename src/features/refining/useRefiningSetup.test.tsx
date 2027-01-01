import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useStationTaxStore } from './stationTaxStore';
import {
  useRefiningSetup,
  useReprocessingTaxRate,
  useReprocessingTaxSource,
} from './useRefiningSetup';
import type { StationTaxRead } from './stationTax';

const station = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('./stationTax', () => ({ loadStationTax: station.load }));

const atStation: StationTaxRead = {
  status: 'station',
  id: 10,
  name: 'Home',
  taxRate: 0.02,
  atStanding: true,
  current: true,
};

beforeEach(async () => {
  useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
  useStationTaxStore.setState({ key: null, read: null });
  await useReprocessingTaxRate.getState().setValue(0.04);
  await useReprocessingTaxSource.getState().setValue('station');
});
afterEach(cleanup);

describe('useRefiningSetup tax source', () => {
  it('is not ready until the station tax is read, then uses it', async () => {
    let resolve: (read: StationTaxRead) => void = () => {};
    station.load.mockReturnValue(new Promise<StationTaxRead>((r) => (resolve = r)));
    const { result } = renderHook(() => useRefiningSetup());
    await waitFor(() => expect(station.load).toHaveBeenCalled());
    expect(result.current.hydrated).toBe(false);
    await act(async () => resolve(atStation));
    await waitFor(() => expect(result.current.hydrated).toBe(true));
    expect(result.current.setup.taxRate).toBe(0.02);
  });

  it('uses the manual tax with no station, and typing a tax switches to Manual', async () => {
    station.load.mockResolvedValue({ status: 'noStation' });
    const { result } = renderHook(() => useRefiningSetup());
    await waitFor(() => expect(result.current.hydrated).toBe(true));
    expect(result.current.setup.taxRate).toBe(0.04);
    await act(() => result.current.setTaxRate(0.03));
    expect(result.current.taxSource).toBe('manual');
    expect(result.current.setup.taxRate).toBe(0.03);
  });
});
