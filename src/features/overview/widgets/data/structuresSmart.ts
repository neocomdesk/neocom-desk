import type { CorpBoardItem } from '@/engine/corp/board';
import { structureStateLabel } from '@/features/corp/boardSources';
import {
  shortStructureName,
  structureWhen,
  type StructureRow,
} from '@/features/corp/structures/structureRows';
import { DAY_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import { UNKNOWN } from './builderKit';
import { fractionBar } from './cellKit';
import type { SmartItem, SmartModel, SmartSection } from './types';

const W = 'overview.widgets.structures';
const S = `${W}.smart`;
export const FUEL_BAR_HORIZON_MS = 30 * DAY_MS;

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
  const { source, fuel, offline } = row;
  const place = grouped ? undefined : system;
  const share =
    fuel?.timing === 'timed' ? fractionBar(fuel.remainingMs ?? 0, FUEL_BAR_HORIZON_MS) : undefined;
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
    alert:
      offline.length > 0
        ? offline
            .map((item) => t('overview.board.serviceOffline', { service: item.detail }))
            .join(', ')
        : undefined,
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
  const calm = lead.tone === 'clear' && !structures.some(({ row }) => row.timer ?? row.unanchor);
  const systems = new Map<string, SmartSection>();
  for (const { structure, first } of ordered) {
    const name = structure.system ?? '';
    const system = systems.get(name) ?? {
      key: `system:${name}`,
      title: structure.system ?? t(`${S}.otherSystems`),
      items: [],
    };
    system.items.push(structureItem(t, structure, first, true));
    systems.set(name, system);
  }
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
            duration:
              ordered[1]!.first === ordered[1]!.structure.row.fuel
                ? t(`${S}.fuelIn`, { duration: second.value })
                : second.value,
          }),
    },
    sections: [{ key: 'structures', items }],
    ...(systems.size > 1 && { groups: [...systems.values()] }),
    legend: t(`${S}.legend`),
  };
}
