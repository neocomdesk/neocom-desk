import { capLists, COMMS_MAX_CHARS, eveClock } from '@/engine/pilotList/commsLine';
import type { HullPlace } from '@/engine/pilotList/dscanThreats';
import { sharedOrgName, type ReportPilot } from '@/engine/pilotList/localReport';
import type { Translate } from '@/lib/translate';
import { R, rangeText } from './text';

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
}

export function commsLine(input: CommsInput): string {
  const { t, local, ships } = input;
  const time = eveClock(input.atMs);
  const head =
    input.system === null
      ? t(`${R}comms.head`, { time })
      : input.near === null
        ? t(`${R}comms.headSystem`, { system: input.system, time })
        : t(`${R}comms.headNear`, { system: input.system, place: input.near, time });

  const entry = ({ typeId, count, minKm, maxKm }: HullPlace) => {
    const name = input.nameOf(typeId);
    return [count > 1 ? `${count} ${name}` : name, rangeText(minKm, maxKm)]
      .filter(Boolean)
      .join(' ');
  };
  const grid = ships?.grid.map(entry) ?? [];
  const scan = ships?.scan.map(entry) ?? [];

  const dangerous = local?.pilots.filter((pilot) => pilot.threat === 'dangerous') ?? [];
  const known =
    local !== null &&
    local.pilots.filter((pilot) => pilot.checked).length === local.total &&
    local.total > 0;
  const names = known && ships === null ? dangerous.map((pilot) => pilot.name) : [];
  const arrived = local?.pilots.filter((pilot) => local.arrivals?.has(pilot.name)) ?? [];
  const added = arrived.map((pilot) =>
    pilot.threat === 'dangerous' ? t(`${R}tagDangerous`, { name: pilot.name }) : pilot.name
  );

  return capLists(
    [grid.length, scan.length, names.length, added.length],
    ([gridShown, scanShown, namesShown, addedShown]) => {
      const capped = (list: string[], shown: number) =>
        [
          ...list.slice(0, shown),
          ...(list.length > shown ? [t(`${R}andMore`, { count: list.length - shown })] : []),
        ].join(', ');
      const parts: string[] = [];
      if (grid.length > 0) parts.push(t(`${R}comms.sentence`, { text: capped(grid, gridShown) }));
      if (scan.length > 0) parts.push(t(`${R}comms.onScan`, { list: capped(scan, scanShown) }));
      if (local !== null) {
        let text = t(`${R}comms.local`, { count: local.total });
        if (known) {
          const org = sharedOrgName(dangerous);
          text +=
            dangerous.length === 0
              ? t(`${R}comms.noneDangerous`)
              : t(`${R}comms.dangerous`, { count: dangerous.length });
          if (org !== null) text += ` (${org})`;
          if (names.length > 0) text += `: ${capped(names, namesShown)}`;
        }
        parts.push(t(`${R}comms.sentence`, { text }));
        if (added.length > 0) {
          parts.push(t(`${R}comms.new`, { list: capped(added, addedShown) }));
        }
      }
      return `${head}: ${parts.join(' ')}`;
    },
    COMMS_MAX_CHARS
  );
}
