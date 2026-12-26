import { changeLabel, type ScanChanges } from '@/engine/pilotList/scanCompare';
import type { ReportPilot } from '@/engine/pilotList/localReport';
import type { Translate } from '@/lib/translate';
import { listText, R } from './text';

export function scanSince(
  changes: ScanChanges,
  nameOf: (typeId: number) => string,
  t: Translate,
  voice: string | undefined
): string {
  if (changes.unchanged) return t(`${R}since.none`);
  return changes.hulls
    .flatMap((change) => {
      const name = nameOf(change.typeId);
      const label = changeLabel(change);
      const lines: string[] = [];
      if (change.nowOnGrid > 0) {
        lines.push(t(`${R}since.nowOnGrid`, { name, context: voice }));
      } else if (change.closer > 0) {
        lines.push(t(`${R}since.closer`, { name }));
      }
      if (change.added > 0 && label !== 'nowOnGrid') {
        lines.push(t(`${R}since.added`, { name, count: change.added }));
      }
      if (change.fewer > 0) lines.push(t(`${R}since.fewer`, { name, count: change.fewer }));
      return lines;
    })
    .join(' ');
}

export function localSince(
  pilots: readonly ReportPilot[],
  arrivals: ReadonlySet<string>,
  left: readonly string[],
  t: Translate,
  language: string
): string {
  const joined = pilots
    .filter((pilot) => arrivals.has(pilot.name))
    .map((pilot) =>
      pilot.threat === 'dangerous' ? t(`${R}tagDangerous`, { name: pilot.name }) : pilot.name
    );
  const lines: string[] = [];
  if (joined.length > 0) {
    lines.push(t(`${R}since.joined`, { count: joined.length, names: listText(joined, language) }));
  }
  if (left.length > 0) {
    lines.push(t(`${R}since.left`, { count: left.length, names: listText(left, language) }));
  }
  return lines.length === 0 ? t(`${R}since.none`) : lines.join(' ');
}
