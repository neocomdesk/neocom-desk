import { combatProbes, moreFact, pinFact, type FactItem } from '@/engine/pilotList/dscanThreats';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import type { ScanChanges } from '@/engine/pilotList/scanCompare';
import { formatDistanceKm } from '@/engine/pilotList/formatDistanceKm';
import {
  dangerousFact,
  FOLD_ABOVE,
  sharedOrgName,
  type ReportPilot,
} from '@/engine/pilotList/localReport';
import type { Translate } from '@/lib/translate';
import type { ShipData } from './shipData';
import { killAge, REPORT } from './text';

export type FactTone = 'bad' | 'none';

export interface Fact {
  id: 'pin' | 'closing' | 'probes' | 'more' | 'dangerous';
  label: string;
  value: string | null;
  detail: string;
  tone: FactTone;
}

const DETAIL_ITEMS = 2;

export interface SummaryInput {
  t: Translate;
  voice: string | undefined;
  absent: string | undefined;
  ships: ShipData | undefined;
  nameOf: (typeId: number) => string;
  rows: readonly DscanRow[] | null;
  changes: ScanChanges | null | undefined;
  pilots: readonly ReportPilot[] | null;
  loading: boolean;
  failed: boolean;
  overflow: number;
  arrivals: ReadonlySet<string> | null;
  now: number;
}

export function buildFacts(input: SummaryInput): Fact[] {
  const { t, voice } = input;
  const label = (id: Fact['id']) => t(`${REPORT}fact.${id}`, { context: voice });
  return [
    ...scanFacts(input).map((fact) => ({ ...fact, label: label(fact.id) })),
    { ...dangerous(input), label: label('dangerous') },
  ];
}

type Unlabelled = Omit<Fact, 'label'>;

function scanFacts(input: SummaryInput): Unlabelled[] {
  const { t, ships, rows, changes, absent, nameOf: name } = input;
  const separator = t(`${REPORT}listSeparator`);
  const ids = ['pin', 'closing', 'probes', 'more'] as const;
  if (rows === null) {
    return ids.map((id) => ({
      id,
      value: '?',
      detail: t(`${REPORT}detail.pasteScan`, { context: absent }),
      tone: 'none',
    }));
  }
  if (ships === undefined) {
    return ids.map((id) => ({ id, value: null, detail: t('common.loading'), tone: 'none' }));
  }
  const item = ({ typeId, count, km }: FactItem) => {
    const hull = count > 1 ? `${count} ${name(typeId)}` : name(typeId);
    return km === null
      ? t(`${REPORT}detail.onScan`, { name: hull })
      : `${hull} ${formatDistanceKm(km)}`;
  };
  const items = (list: readonly FactItem[]) => {
    const shown = list.slice(0, DETAIL_ITEMS).map(item);
    if (list.length > DETAIL_ITEMS) {
      shown.push(t(`${REPORT}andMore`, { count: list.length - DETAIL_ITEMS }));
    }
    return shown.join(separator);
  };

  const pin = pinFact(rows, ships.infoOf);
  const pinned: Unlabelled =
    pin.count === 0
      ? { id: 'pin', value: '0', detail: t(`${REPORT}detail.noneOnScan`), tone: 'none' }
      : {
          id: 'pin',
          value: pin.nearest === null ? String(pin.count) : formatDistanceKm(pin.nearest.km),
          detail:
            pin.nearest === null
              ? items(pin.others)
              : [name(pin.nearest.typeId), items(pin.others)]
                  .filter(Boolean)
                  .join(t(`${REPORT}sentenceSeparator`)),
          tone: 'bad',
        };

  let closing: Unlabelled;
  if (changes === undefined) {
    closing = { id: 'closing', value: null, detail: t('common.loading'), tone: 'none' };
  } else if (changes === null) {
    closing = { id: 'closing', value: '?', detail: t(`${REPORT}detail.needsSecond`), tone: 'none' };
  } else if (changes.closing.length === 0) {
    const detail = changes.unchanged ? 'nothingNew' : 'noneClosing';
    closing = { id: 'closing', value: '0', detail: t(`${REPORT}detail.${detail}`), tone: 'none' };
  } else {
    const details = (['grid', 'closer'] as const).flatMap((reason) => {
      const names = [
        ...new Set(changes.closing.filter((c) => c.reason === reason).map((c) => name(c.typeId))),
      ];
      return names.length === 0
        ? []
        : [t(`${REPORT}detail.${reason}`, { names: names.join(separator) })];
    });
    closing = {
      id: 'closing',
      value: String(changes.closing.length),
      detail: details.join(t(`${REPORT}sentenceSeparator`)),
      tone: 'bad',
    };
  }

  const probes = combatProbes(rows);
  const probed: Unlabelled = {
    id: 'probes',
    value: String(probes.count),
    detail:
      probes.count === 0
        ? t(`${REPORT}detail.noneOnScan`)
        : probes.km === null
          ? t(`${REPORT}detail.probesOnScan`)
          : t(`${REPORT}detail.nearest`, { distance: formatDistanceKm(probes.km) }),
    tone: probes.count === 0 ? 'none' : 'bad',
  };

  const more = moreFact(rows, ships.infoOf);
  const [first] = more.items;
  const brought: Unlabelled = {
    id: 'more',
    value: String(more.count),
    detail:
      first === undefined
        ? t(`${REPORT}detail.noMore`)
        : more.count === 1
          ? [
              name(first.typeId),
              first.km === null ? t(`${REPORT}onScanLower`) : formatDistanceKm(first.km),
            ].join(separator)
          : items(more.items),
    tone: more.count === 0 ? 'none' : 'bad',
  };
  return [pinned, closing, probed, brought];
}

function dangerous(input: SummaryInput): Unlabelled {
  const { t, pilots, loading, failed, overflow, arrivals, now } = input;
  const id = 'dangerous';
  if (pilots === null) {
    return {
      id,
      value: '?',
      detail: t(`${REPORT}detail.pasteLocal`, { context: input.absent }),
      tone: 'none',
    };
  }
  if (failed) {
    return { id, value: '?', detail: t('travel.pilot.list.failedTitle'), tone: 'none' };
  }
  const fact = dangerousFact(pilots, arrivals);
  if (loading || fact.pending) {
    return { id, value: null, detail: t('common.loading'), tone: 'none' };
  }
  const total = fact.total + overflow;
  const shared = sharedOrgName(pilots.filter((pilot) => pilot.threat === 'dangerous'));
  let detail: string;
  if (fact.checked < total) {
    detail = t(`${REPORT}detail.partChecked`, {
      count: fact.dangerous,
      checked: fact.checked,
      total,
    });
  } else if (fact.newNames.length > 0) {
    detail = t(`${REPORT}detail.newNames`, {
      count: fact.newNames.length,
      names: fact.newNames.slice(0, DETAIL_ITEMS).join(t(`${REPORT}listSeparator`)),
    });
  } else if (total > FOLD_ABOVE && fact.dangerous > 0 && shared !== null) {
    detail = t(`${REPORT}detail.allIn`, { name: shared });
  } else if (fact.lastKillMs !== null) {
    detail = t(`${REPORT}detail.lastKill`, {
      age: killAge(now, fact.lastKillMs, fact.lastKillByDay, t),
    });
  } else {
    detail = t(`${REPORT}detail.noKills`);
  }
  return {
    id,
    value: t(`${REPORT}ofTotal`, { count: fact.dangerous, total }),
    detail,
    tone: fact.dangerous > 0 ? 'bad' : 'none',
  };
}
