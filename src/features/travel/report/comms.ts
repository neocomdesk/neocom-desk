import { capLists, COMMS_MAX_CHARS } from '@/engine/pilotList/commsLine';
import type { HullPlace } from '@/engine/pilotList/dscanThreats';
import { formatDistanceRange } from '@/engine/pilotList/formatDistanceKm';
import { sharedOrgName, type ReportPilot } from '@/engine/pilotList/localReport';
import { eveTimeOfDay } from '@/lib/eveTime';
import type { Translate } from '@/lib/translate';
import { REPORT } from './text';

export interface CommsInput {
  t: Translate;
  atMs: number;
  system: string | null;
  near: string | null;
  ships: { grid: HullPlace[]; scan: HullPlace[] } | null;
  nameOf: (typeId: number) => string;
  local: {
    pilots: readonly ReportPilot[];
    total: number;
    arrivals: ReadonlySet<string> | null;
  } | null;
  update: boolean;
}

export function commsLine(input: CommsInput): string | null {
  const { t, local, ships } = input;
  const time = eveTimeOfDay(input.atMs);
  const head =
    input.system === null
      ? t(`${REPORT}comms.head`, { time })
      : input.near === null
        ? t(`${REPORT}comms.headSystem`, { system: input.system, time })
        : t(`${REPORT}comms.headNear`, { system: input.system, place: input.near, time });

  const entry = ({ typeId, count, minKm, maxKm }: HullPlace) => {
    const name = input.nameOf(typeId);
    return [count > 1 ? `${count} ${name}` : name, formatDistanceRange(minKm, maxKm)]
      .filter(Boolean)
      .join(' ');
  };
  const dangerous = local?.pilots.filter((pilot) => pilot.threat === 'dangerous') ?? [];
  const known =
    local !== null &&
    local.pilots.filter((pilot) => pilot.checked).length === local.total &&
    local.total > 0;
  const arrived = local?.pilots.filter((pilot) => local.arrivals?.has(pilot.name)) ?? [];
  const added = arrived.map((pilot) =>
    pilot.threat === 'dangerous' ? t(`${REPORT}tagDangerous`, { name: pilot.name }) : pilot.name
  );
  const update = input.update && added.length > 0;
  const grid = ships?.grid.map(entry) ?? [];
  const scan = update ? [] : (ships?.scan.map(entry) ?? []);
  const names = known && ships === null ? dangerous.map((pilot) => pilot.name) : [];
  if (grid.length === 0 && scan.length === 0 && local === null) return null;

  return capLists(
    [grid.length, scan.length, names.length, added.length],
    ([gridShown, scanShown, namesShown, addedShown]) => {
      const capped = (list: string[], shown: number) =>
        [
          ...list.slice(0, shown),
          ...(list.length > shown ? [t(`${REPORT}andMore`, { count: list.length - shown })] : []),
        ].join(t(`${REPORT}listSeparator`));
      const sentence = (text: string) => t(`${REPORT}comms.sentence`, { text });
      const parts: string[] = [];
      if (grid.length > 0) parts.push(sentence(capped(grid, gridShown)));
      if (scan.length > 0) {
        parts.push(t(`${REPORT}comms.onScan`, { list: capped(scan, scanShown) }));
      }
      if (local !== null) {
        let text = t(`${REPORT}comms.local`, { count: local.total });
        if (known) {
          const org = update ? null : sharedOrgName(dangerous);
          text +=
            dangerous.length === 0
              ? t(`${REPORT}comms.noneDangerous`)
              : t(`${REPORT}comms.dangerous`, { count: dangerous.length });
          if (org !== null) text += t(`${REPORT}comms.org`, { name: org });
          if (names.length > 0) {
            text = t(`${REPORT}comms.withNames`, { text, names: capped(names, namesShown) });
          }
        }
        parts.push(sentence(text));
        if (added.length > 0) {
          parts.push(t(`${REPORT}comms.new`, { list: capped(added, addedShown) }));
        }
      }
      return t(`${REPORT}comms.line`, { head, body: parts.join(' ') });
    },
    COMMS_MAX_CHARS
  );
}
