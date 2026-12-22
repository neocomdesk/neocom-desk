export const DAY_HOURS = 24;

export interface PlayHours {
  start: number;
  end: number;
}

export function wrapHour(hour: number): number {
  return ((hour % DAY_HOURS) + DAY_HOURS) % DAY_HOURS;
}

export function hourShift(offsetMinutes: number): number {
  return Math.floor(offsetMinutes / 60);
}

export function rotateWeek(
  utcWeek: readonly (readonly number[])[],
  offsetMinutes: number
): number[][] {
  const flat = utcWeek.flat();
  const shift = hourShift(offsetMinutes);
  return utcWeek.map((_, day) =>
    Array.from({ length: DAY_HOURS }, (_, hour) => {
      const utcIndex = day * DAY_HOURS + hour - shift + flat.length;
      return flat[utcIndex % flat.length]!;
    })
  );
}

export function busiestHour(
  week: readonly (readonly number[])[]
): { day: number; hour: number; count: number } | null {
  const flat = week.flat();
  const count = Math.max(0, ...flat);
  if (count === 0) return null;
  const index = flat.indexOf(count);
  return { day: Math.floor(index / DAY_HOURS), hour: index % DAY_HOURS, count };
}

export function hoursInRange({ start, end }: PlayHours): Set<number> {
  const hours = new Set<number>();
  for (let hour = start; hour !== end; hour = wrapHour(hour + 1)) hours.add(hour);
  return hours;
}

export function shareInHours(
  counts: readonly number[],
  hours: ReadonlySet<number>
): { inRange: number; total: number; share: number } {
  let total = 0;
  let inRange = 0;
  counts.forEach((count, hour) => {
    total += count;
    if (hours.has(hour)) inRange += count;
  });
  return { inRange, total, share: total === 0 ? 0 : Math.round((inRange / total) * 100) };
}
