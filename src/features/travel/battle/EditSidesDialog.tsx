import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, LiveNote, Modal, SearchInput, SegmentedControl } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { MAX_SIDES, type Battle } from '@/engine/losses/battle';
import { formatBattleSides } from '@/engine/losses/battleLink';
import { OrgLogo } from '@/features/entities';
import { formatNumber } from '@/lib/numberLocale';
import { SideMark, type NameOf } from './battleParts';
import { SIDE_LETTERS } from './sideStyle';
import type { BattleSides } from './useBattle';

const OTHERS = 'others';
const SEARCH_FROM = 12;

type Picks = ReadonlyMap<number, number>;

function picksOf(sides: BattleSides): Picks {
  return new Map(sides.flatMap((ids, side) => ids.map((id): [number, number] => [id, side])));
}

function sidesOf(picks: Picks, count: number, groupIds: readonly number[]): number[][] {
  return Array.from({ length: count }, (_, side) =>
    groupIds.filter((id) => picks.get(id) === side)
  ).filter((ids) => ids.length > 0);
}

const sameSides = (a: BattleSides, b: BattleSides) => {
  const key = (sides: BattleSides) =>
    formatBattleSides(sides.map((ids) => [...ids].sort((x, y) => x - y)));
  return key(a) === key(b);
};

export function EditSidesDialog({
  battle,
  original: liveOriginal,
  nameOf,
  onApply,
  onClose,
}: {
  battle: Battle;
  original: BattleSides;
  nameOf: NameOf;
  onApply: (sides: BattleSides | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [groups] = useState(() => [battle.others, ...battle.sides].flatMap((side) => side.groups));
  const [original] = useState(liveOriginal);
  const groupIds = groups.map(({ id }) => id);
  const [opened] = useState(() => battle.sides.map((side) => side.groups.map(({ id }) => id)));
  const [picks, setPicks] = useState<Picks>(() => picksOf(opened));
  const [count, setCount] = useState(Math.max(2, opened.length));
  const [query, setQuery] = useState('');

  const originalPicks = picksOf(original);
  const next = sidesOf(picks, count, groupIds);
  const isOriginal = sameSides(next, original);
  const emptySide = !isOriginal && next.length < count;
  const lead = (side: number) =>
    groups.filter(({ id }) => picks.get(id) === side).sort((a, b) => b.pilots - a.pilots)[0]?.id;
  const move = (id: number, side: number | null) => {
    const moved = new Map(picks);
    if (side === null) moved.delete(id);
    else moved.set(id, side);
    setPicks(moved);
  };
  const reset = () => {
    setPicks(originalPicks);
    setCount(Math.max(2, original.length));
  };
  const toggleThird = () => {
    if (count < MAX_SIDES) return setCount(MAX_SIDES);
    setCount(MAX_SIDES - 1);
    setPicks(new Map([...picks].filter(([, side]) => side < MAX_SIDES - 1)));
  };
  const wanted = query.trim().toLowerCase();
  const rows = groups.filter(({ id }) => nameOf(id).toLowerCase().includes(wanted));
  const letters = SIDE_LETTERS.slice(0, count);

  return (
    <Modal
      open
      onClose={onClose}
      title={t('travel.battle.editSides')}
      placement="medium"
      sheetOnPhone
      dirty={!sameSides(next, opened)}
      footer={
        <div className="flex w-full justify-between gap-2">
          <Button disabled={isOriginal} onClick={reset}>
            {t('travel.battle.reset')}
          </Button>
          <Button
            variant="primary"
            disabled={emptySide}
            onClick={() => onApply(isOriginal ? null : next)}
          >
            {t('travel.battle.apply')}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-text-dim">{t('travel.battle.editIntro')}</p>
      <div className="my-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-2 text-sm">
        {letters.map((letter, side) => {
          const id = lead(side);
          return (
            <span key={letter} className="flex min-w-0 items-center gap-2">
              <SideMark side={side} />
              <span className="truncate">
                {id === undefined ? t('travel.battle.nobodyYet') : nameOf(id)}
              </span>
            </span>
          );
        })}
        <Button size="sm" className="max-md:basis-full md:ml-auto" onClick={toggleThird}>
          {count < MAX_SIDES ? t('travel.battle.addThird') : t('travel.battle.removeThird')}
        </Button>
      </div>
      {emptySide && (
        <LiveNote className="mb-2 text-xs text-warning">{t('travel.battle.emptySide')}</LiveNote>
      )}
      {groups.length > SEARCH_FROM && (
        <SearchInput
          aria-label={t('travel.battle.findGroup')}
          placeholder={t('travel.battle.findGroup')}
          className="w-full"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      {rows.length === 0 && (
        <p className="py-3 text-sm text-text-dim">{t('travel.battle.noGroupMatches')}</p>
      )}
      <ul className="divide-y divide-line text-sm">
        {rows.map(({ id, kind, pilots }) => {
          const side = picks.get(id);
          return (
            <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
              <OrgLogo kind={kind} id={id} size="md" />
              <span className="min-w-0 flex-1 max-md:basis-[80%]">
                <span className="flex items-center gap-2">
                  <span className="truncate">{nameOf(id)}</span>
                  {side !== originalPicks.get(id) && (
                    <Pill tone="accent">{t('travel.battle.moved')}</Pill>
                  )}
                </span>
                <span className="block text-xs text-text-dim">
                  {t('travel.battle.pilots', { count: pilots, shown: formatNumber(pilots) })}
                </span>
              </span>
              <SegmentedControl
                label={t('travel.battle.sideFor', { name: nameOf(id) })}
                className="max-md:w-full md:!w-64"
                fill
                size="sm"
                value={side === undefined ? OTHERS : String(side)}
                onChange={(value) => move(id, value === OTHERS ? null : Number(value))}
                options={[
                  ...letters.map((letter, index) => ({ value: String(index), label: letter })),
                  { value: OTHERS, label: t('travel.battle.others') },
                ]}
              />
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
