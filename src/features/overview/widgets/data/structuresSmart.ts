import type { CorpBoardItem } from '@/engine/corp/board';
import { structureStateLabel } from '@/features/corp/boardSources';
import {
  shortStructureName,
  structureWhen,
  type StructureRow,
} from '@/features/corp/structures/structureRows';
import type { Translate } from '@/lib/translate';
import { UNKNOWN } from './builderKit';
import { fuelShare } from './cellKit';
import { smartGroups } from './smartGroups';
import type { SmartItem, SmartModel } from './types';

const W = 'overview.widgets.structures';
const S = `${W}.smart`;

export interface SmartStructure {
  row: StructureRow;
  system: string | undefined;
  corp: string | undefined;
  to: string;
}

const endsAt = (item: CorpBoardItem): number =>
  item.timing === 'passed' ? Number.NEGATIVE_INFINITY : (item.deadlineMs ?? Infinity);

function firstToEnd({ timer, unanchor, fuel, gas }: StructureRow): CorpBoardItem | undefined {
  return [timer, unanchor, fuel, gas]
    .filter((item): item is CorpBoardItem => item !== undefined && item.timing !== 'untimed')
    .sort((a, b) => endsAt(a) - endsAt(b))[0];
}

const TIMER_LABEL: Readonly<Record<string, string>> = {
  armor_reinforce: `${S}.armorTimer`,
  hull_reinforce: `${S}.hullTimer`,
  unanchoring: 'corp.structures.col.unanchoring',
  reinforced: 'overview.widgets.corpStarbases.state.reinforced',
};

function endLabel(t: Translate, row: StructureRow, item: CorpBoardItem): string {
  if (item.kind === 'structureTimer') {
    const known = TIMER_LABEL[item.detail];
    return known ? t(known) : structureStateLabel(item.detail);
  }
  return item === row.gas ? t(`${S}.gas`) : t(`${S}.fuel`);
}

function structureItem(
  t: Translate,
  { row, system, corp, to }: SmartStructure,
  first: CorpBoardItem | undefined,
  grouped: boolean
): SmartItem {
  const { source, fuel, timer, unanchor, offline } = row;
  const place = grouped ? undefined : system;
  const share = fuel && fuelShare(fuel);
  const laterTimers = [timer, unanchor].filter(
    (item): item is CorpBoardItem =>
      item !== undefined && item !== first && item.timing !== 'untimed'
  );
  const alerts = [
    ...laterTimers.map((item) => `${endLabel(t, row, item)} ${structureWhen(item, t)}`),
    ...offline.map((item) => t('overview.board.serviceOffline', { service: item.detail })),
  ];
  return {
    key: String(source.structureId),
    picture: source.typeId === undefined ? undefined : { kind: 'item', typeId: source.typeId },
    name: shortStructureName(source.name),
    detail: [place, corp].filter(Boolean).join(' · ') || undefined,
    facts: [
      place,
      corp,
      fuel && fuel !== first ? t(`${S}.fuelIn`, { duration: structureWhen(fuel, t) }) : undefined,
    ].filter((fact): fact is string => fact !== undefined),
    alert: alerts.join(', ') || undefined,
    value: first ? structureWhen(first, t) : UNKNOWN,
    note: first && endLabel(t, row, first),
    tone: first?.severity ?? 'clear',
    ...(share !== undefined && { bar: { share, low: row.lowFuel } }),
    to,
  };
}

export function structuresSmart(
  t: Translate,
  structures: readonly SmartStructure[]
): SmartModel | undefined {
  const ordered = structures
    .map((structure) => ({ structure, first: firstToEnd(structure.row) }))
    .sort((a, b) => {
      const left = a.first ? endsAt(a.first) : Infinity;
      const right = b.first ? endsAt(b.first) : Infinity;
      return left === right ? 0 : left - right;
    });
  const items = ordered.map(({ structure, first }) => structureItem(t, structure, first, false));
  const lead = items[0];
  if (!lead) return undefined;
  const second = items[1];
  const secondEnd = ordered[1]?.first;
  const secondIsFuel =
    secondEnd?.timing === 'timed' && secondEnd === ordered[1]?.structure.row.fuel;
  const calm = lead.tone === 'clear' && !structures.some(({ row }) => row.timer ?? row.unanchor);
  const systems = smartGroups(
    ordered,
    ({ structure }) => structure.system,
    ({ structure }) => ({ title: structure.system ?? t(`${S}.otherSystems`) }),
    ({ structure, first }) => structureItem(t, structure, first, true)
  );
  return {
    layout: 'rows',
    lead: {
      pictures: lead.picture ? [lead.picture] : [],
      name: lead.name,
      state: lead.value,
      tone: lead.tone,
      detail: [lead.note, lead.alert].filter(Boolean).join(' · ') || undefined,
      next: calm
        ? t(`${S}.noTimers`)
        : second &&
          t('overview.widgets.industry.next', {
            name: second.name,
            duration: secondIsFuel ? t(`${S}.fuelIn`, { duration: second.value }) : second.value,
          }),
    },
    sections: [{ key: 'structures', items }],
    ...(systems.length > 1 && { groups: systems }),
    legend: t(`${S}.legend`),
  };
}
