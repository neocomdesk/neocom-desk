export { eveClock } from '@/lib/eveTime';

export function hoursLabel(hours: number): string {
  const total = Math.max(0, Math.round(hours));
  if (total < 48) return `${total} h`;
  const days = Math.floor(total / 24);
  const rest = total % 24;
  return rest === 0 ? `${days} d` : `${days} d ${rest} h`;
}
