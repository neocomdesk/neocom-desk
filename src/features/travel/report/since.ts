import { changeLabels, type ScanChanges } from '@/engine/pilotList/scanCompare';
import type { ReportPilot } from '@/engine/pilotList/localReport';
import { formatList } from '@/lib/listFormat';
import type { Translate } from '@/lib/translate';
import { REPORT } from './text';

const NAMES_SHOWN = 5;

export function scanSince(
  changes: ScanChanges,
  nameOf: (typeId: number) => string,
  t: Translate,
  voice: string | undefined
): string | null {
  const lines = changes.hulls.flatMap((change) => {
    const name = nameOf(change.typeId);
    const labels = changeLabels(change);
    const out: string[] = [];
    if (change.nowOnGrid > 0) {
      out.push(t(`${REPORT}since.nowOnGrid`, { name, context: voice }));
    } else if (change.closer > 0) {
      out.push(t(`${REPORT}since.closer`, { name }));
    }
    if (labels.includes('added')) {
      out.push(t(`${REPORT}since.added`, { name, count: change.added - change.newOnGrid }));
    }
    if (change.fewer > 0) out.push(t(`${REPORT}since.fewer`, { name, count: change.fewer }));
    if (change.noDistance > 0) out.push(t(`${REPORT}since.noDistance`, { name }));
    return out;
  });
  return lines.length === 0 ? null : lines.join(' ');
}

export function localSince(
  pilots: readonly ReportPilot[],
  arrivals: ReadonlySet<string>,
  left: readonly string[],
  t: Translate
): string | null {
  const capped = (names: readonly string[]) =>
    formatList(
      names.length > NAMES_SHOWN
        ? [
            ...names.slice(0, NAMES_SHOWN),
            t(`${REPORT}andMore`, { count: names.length - NAMES_SHOWN }),
          ]
        : names
    );
  const joined = pilots
    .filter((pilot) => arrivals.has(pilot.name))
    .map((pilot) =>
      pilot.threat === 'dangerous' ? t(`${REPORT}tagDangerous`, { name: pilot.name }) : pilot.name
    );
  const lines: string[] = [];
  if (joined.length > 0) lines.push(t(`${REPORT}since.joined`, { names: capped(joined) }));
  if (left.length > 0) lines.push(t(`${REPORT}since.left`, { names: capped(left) }));
  return lines.length === 0 ? null : lines.join(' ');
}
