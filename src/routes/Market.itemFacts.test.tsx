import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ESI_BASE_URL } from '@/esi/client';
import { utcDay } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import {
  RIFTER_REGION_ID,
  historyHandler,
  installMarketHarness,
  renderMarketRoute,
  server,
} from '@/test/marketPage';

vi.mock('@/sde/loadSde', async () => (await import('@/test/marketMocks')).loadSdeMock());
vi.mock('@/sde/loadTypeInfo', async () => (await import('@/test/marketMocks')).loadTypeInfoMock());
vi.mock('@/features/market/PriceHistoryChart', async () =>
  (await import('@/test/marketMocks')).priceHistoryChartMock()
);
vi.mock('virtual:pwa-register/react', async () =>
  (await import('@/test/marketMocks')).pwaRegisterMock()
);
vi.mock('@/sde/loadMarketSde', async () =>
  (await import('@/test/marketMocks')).loadMarketSdeMock()
);

vi.mock('@/features/route/currentSystem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/route/currentSystem')>();
  return {
    ...actual,
    useJumpRangeFilter: (...args: Parameters<typeof actual.useJumpRangeFilter>) => {
      const real = actual.useJumpRangeFilter(...args);
      return args[1] === 'any' ? real : APPLIED_RANGE;
    },
  };
});

installMarketHarness();

const APPLIED_RANGE = vi.hoisted(() => ({
  status: 'ready' as const,
  allowed: new Set([30000142]),
  jumps: new Map([[30000142, 0]]),
  jumpsStatus: 'ready' as const,
}));

const history = Array.from({ length: 60 }, (_, i) => ({
  date: utcDay(Date.now() - (60 - i) * DAY_MS),
  average: 100,
  highest: 100,
  lowest: 100,
  order_count: 1,
  volume: 10,
}));

const freshSells = [1, 2, 3].map((id) => ({
  order_id: id,
  type_id: 587,
  is_buy_order: false,
  price: 100 + id,
  location_id: 60003760,
  system_id: 30000142,
  volume_remain: 3,
  volume_total: 3,
  min_volume: 1,
  duration: 90,
  issued: new Date(Date.now() - HOUR_MS).toISOString(),
  range: 'region',
}));

const WAR = 'Price war';

function open(query: string) {
  server.use(
    http.get(`${ESI_BASE_URL}/markets/${RIFTER_REGION_ID}/orders`, () =>
      HttpResponse.json(freshSells, { headers: { 'X-Pages': '1' } })
    ),
    historyHandler({ count: 0 }, RIFTER_REGION_ID, { 587: history })
  );
  window.history.pushState({}, '', `/market?type=587&region=${RIFTER_REGION_ID}${query}`);
  renderMarketRoute();
}

describe('Market Browser item facts', () => {
  it('reads the orders of the place before the Browser filters', async () => {
    open('&browser.sec=low');
    expect(await screen.findByText(WAR)).toBeInTheDocument();
  });

  it('drops the order facts while a Jump Range is set', async () => {
    open('&browser.jumps=5');
    expect(await screen.findByText('0%')).toBeInTheDocument();
    expect(screen.queryByText(WAR)).not.toBeInTheDocument();
  });
});
