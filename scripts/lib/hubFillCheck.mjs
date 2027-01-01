const DAY_MINUTES = 1440;
const MIN_COVERED_MINUTES = 720;
const OVER_TOLERANCE = 1.05;
const PRICE_TOLERANCE = 0.05;

const FILL_UNITS = 0;
const FILL_ISK = 1;
const VANISHED_UNITS = 7;
const PLEX_TYPE_ID = 44992;

const sum = (values) => values.reduce((total, value) => total + value, 0);
const rate = (values, test) => (values.length ? values.filter(test).length / values.length : null);

export function percentile(values, fraction) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * fraction;
  const low = Math.floor(at);
  const high = Math.ceil(at);
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low);
}

export function isUsableDay(day) {
  return (
    typeof day?.day === 'string' &&
    typeof day.types === 'object' &&
    day.types !== null &&
    day.spanMinutes >= MIN_COVERED_MINUTES
  );
}

export function sampleTypes(days, count) {
  const totals = new Map();
  for (const { types } of days) {
    for (const [id, [sell, buy]] of Object.entries(types)) {
      const total = totals.get(id) ?? { sell: 0, buy: 0, isk: 0 };
      total.sell += sell[FILL_UNITS];
      total.buy += buy[FILL_UNITS];
      total.isk += sell[FILL_ISK] + buy[FILL_ISK];
      totals.set(id, total);
    }
  }
  const ranked = [...totals]
    .filter(([id, t]) => Number(id) !== PLEX_TYPE_ID && t.sell > 0 && t.buy > 0)
    .sort(([, a], [, b]) => b.isk - a.isk)
    .map(([id]) => Number(id));
  if (ranked.length <= count) return ranked;
  return Array.from({ length: count }, (_, i) => ranked[Math.floor((i * ranked.length) / count)]);
}

export function typeDays(days, typeId, history) {
  return days.map((day) => {
    const [sell, buy] = day.types[typeId] ?? [[], []];
    const traded = history.get(day.day);
    return {
      coverage: day.spanMinutes / DAY_MINUTES,
      sell: sell[FILL_UNITS] ?? 0,
      buy: buy[FILL_UNITS] ?? 0,
      sellIsk: sell[FILL_ISK] ?? 0,
      buyIsk: buy[FILL_ISK] ?? 0,
      vanished: (sell[VANISHED_UNITS] ?? 0) + (buy[VANISHED_UNITS] ?? 0),
      volume: traded?.volume ?? 0,
      lowest: traded?.lowest ?? null,
      highest: traded?.highest ?? null,
    };
  });
}

export function windowStats(rows) {
  const total = (key) => sum(rows.map((row) => row[key]));
  const coverage = total('coverage');
  const sell = total('sell');
  const buy = total('buy');
  const volume = total('volume');
  const sellPerDay = sell / coverage;
  const buyPerDay = buy / coverage;
  const volumePerDay = volume / rows.length;
  const vwaps = [sell > 0 ? total('sellIsk') / sell : null, buy > 0 ? total('buyIsk') / buy : null];
  const traded = rows.filter((row) => row.lowest !== null);
  const low = Math.min(...traded.map((row) => row.lowest)) * (1 - PRICE_TOLERANCE);
  const high = Math.max(...traded.map((row) => row.highest)) * (1 + PRICE_TOLERANCE);
  const filled = vwaps.filter((price) => price !== null);
  return {
    sell,
    buy,
    volume,
    sellPerDay,
    buyPerDay,
    slowerPerDay: Math.min(sellPerDay, buyPerDay),
    volumePerDay,
    share: volume > 0 ? (sell + buy) / volume : null,
    scaledShare: volume > 0 ? (sellPerDay + buyPerDay) / volumePerDay : null,
    vanished: total('vanished'),
    upperShare: volume > 0 ? (sell + buy + total('vanished')) / volume : null,
    over: sell + buy > volume * OVER_TOLERANCE,
    scaledOver: sellPerDay + buyPerDay > volumePerDay * OVER_TOLERANCE,
    sellAboveBuy: filled.length === 2 ? vwaps[0] >= vwaps[1] : null,
    pricesInRange:
      filled.length > 0 && traded.length > 0
        ? filled.every((price) => price >= low && price <= high)
        : null,
  };
}

export function toWindows(items, size) {
  const count = Math.floor(items.length / size);
  const start = items.length - count * size;
  return Array.from({ length: count }, (_, i) =>
    items.slice(start + i * size, start + (i + 1) * size)
  );
}

function ranks(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return values.map((value) => (sorted.indexOf(value) + sorted.lastIndexOf(value)) / 2);
}

export function rankCorrelation(left, right) {
  const a = ranks(left);
  const b = ranks(right);
  const meanA = sum(a) / a.length;
  const meanB = sum(b) / b.length;
  const covariance = sum(a.map((value, i) => (value - meanA) * (b[i] - meanB)));
  const spreadA = sum(a.map((value) => (value - meanA) ** 2));
  const spreadB = sum(b.map((value) => (value - meanB) ** 2));
  return covariance / Math.sqrt(spreadA * spreadB);
}

export function summarize(windowsByType) {
  const all = windowsByType.flat();
  const traded = all.filter((w) => w.volume > 0);
  const pairs = windowsByType.flatMap((windows) => windows.slice(1).map((w, i) => [windows[i], w]));
  const changes = pairs
    .filter(([before]) => before.slowerPerDay > 0)
    .map(([before, after]) => Math.abs(after.slowerPerDay / before.slowerPerDay - 1));
  const known = (key) => all.map((w) => w[key]).filter((value) => value !== null);
  const shares = traded.map((w) => w.share);
  return {
    windows: all.length,
    overRate: rate(all, (w) => w.over),
    scaledOverRate: rate(all, (w) => w.scaledOver),
    shareP10: percentile(shares, 0.1),
    shareMedian: percentile(shares, 0.5),
    shareP90: percentile(shares, 0.9),
    scaledShareMedian: percentile(
      traded.map((w) => w.scaledShare),
      0.5
    ),
    pooledShare: sum(all.map((w) => w.sell + w.buy)) / sum(all.map((w) => w.volume)),
    pooledUpperShare:
      sum(all.map((w) => w.sell + w.buy + w.vanished)) / sum(all.map((w) => w.volume)),
    upperBelowVolumeRate: rate(traded, (w) => w.upperShare < 1),
    upperOverRate: rate(traded, (w) => w.upperShare > OVER_TOLERANCE),
    bothSidesRate: rate(all, (w) => w.slowerPerDay > 0),
    slowerChangeMedian: percentile(changes, 0.5),
    slowerChangeP90: percentile(changes, 0.9),
    slowerRankCorrelation: pairs.length
      ? rankCorrelation(
          pairs.map(([before]) => before.slowerPerDay),
          pairs.map(([, after]) => after.slowerPerDay)
        )
      : null,
    sellAboveBuyRate: rate(known('sellAboveBuy'), Boolean),
    pricesInRangeRate: rate(known('pricesInRange'), Boolean),
  };
}
