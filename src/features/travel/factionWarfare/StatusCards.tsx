import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Eyebrow, ProgressBar } from '@/components/ui';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import {
  insurgencyRace,
  type Insurgency,
  type PirateFaction,
} from '@/engine/factionWarfare/warfareDoc';
import type { Warzone } from '@/engine/factionWarfare/warzone';
import type { FwSystemState } from '@/engine/starMap/fwNearest';
import { cx } from '@/lib/cx';
import { TugBar } from './parts';
import { insurgencyOf, PIRATES, warScore, WARZONES, type WarView } from './warViews';

export interface Feed<T> {
  data: T | null;
  failed: boolean;
  age: ReactNode;
}

type Wars = ReadonlyMap<number, FwSystemState> | null;
type Insurgencies = readonly Insurgency[] | null;

function StatusCard({
  selected,
  onSelect,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cx(
        interactiveClassName,
        focusRingClassName,
        'flex min-w-0 flex-col gap-2 rounded-xs border p-3 text-left',
        selected
          ? 'border-accent bg-accent/10 active:bg-accent/22 shadow-[inset_0_-2px_0_var(--color-accent)]'
          : 'border-line bg-panel/85 hover:bg-panel-2 active:bg-panel'
      )}
    >
      {children}
    </button>
  );
}

interface CardProps {
  selected: boolean;
  failed: boolean;
  onSelect: () => void;
}

function WarzoneCard({ zone, wars, failed, ...card }: CardProps & { zone: Warzone; wars: Wars }) {
  const { t } = useTranslation();
  const sides = warScore(zone, wars);
  return (
    <StatusCard {...card}>
      <span className="flex items-baseline justify-between gap-2">
        {sides.map(({ faction, held }, i) => (
          <span key={faction} className={cx('min-w-0', i === 1 && 'text-right')}>
            <span className="block text-xs text-text-dim">
              {t(`travel.starMap.faction.${faction}`)}
            </span>
            <span className="text-xl font-semibold tabular-nums">{wars ? held : '—'}</span>
          </span>
        ))}
      </span>
      <TugBar sides={sides} className="h-2" />
      <span className="text-xs text-text-dim">
        {t(failed ? 'travel.factionWarfare.cardFailed' : 'travel.factionWarfare.systemsHeld')}
      </span>
    </StatusCard>
  );
}

function InsurgencyCard({
  pirate,
  insurgencies,
  failed,
  ...card
}: CardProps & { pirate: PirateFaction; insurgencies: Insurgencies }) {
  const { t } = useTranslation();
  const insurgency = insurgencyOf(insurgencies, pirate);
  const corrupted = insurgency ? insurgencyRace(insurgency).corrupted : 0;
  const ended = insurgencies !== null && !insurgency;
  const caption = failed ? 'cardFailed' : ended ? 'noInsurgency' : 'systemsCorrupted';
  return (
    <StatusCard {...card}>
      <span className="block">
        <span className="block truncate text-xs text-text-dim">
          {t(`travel.factionWarfare.pirate.${pirate}`)}
        </span>
        <span className="text-xl font-semibold tabular-nums">{insurgency ? corrupted : '—'}</span>
        {insurgency && (
          <span className="text-xs text-text-dim">
            {' '}
            {t('travel.factionWarfare.ofNeeded', { needed: insurgency.corruptionNeeded })}
          </span>
        )}
      </span>
      <ProgressBar
        label={t('travel.factionWarfare.systemsCorrupted')}
        decorative
        size="md"
        tone="danger"
        value={corrupted}
        max={insurgency?.corruptionNeeded ?? 1}
      />
      <span className="text-xs text-text-dim">{t(`travel.factionWarfare.${caption}`)}</span>
    </StatusCard>
  );
}

function CardGroup({
  title,
  age,
  children,
}: {
  title: string;
  age: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex items-center gap-2">
        <Eyebrow>{title}</Eyebrow>
        {age}
      </div>
      <div className="grid grid-cols-2 gap-2 md:gap-4">{children}</div>
    </section>
  );
}

export function StatusCards({
  view,
  onView,
  wars,
  insurgencies,
}: {
  view: WarView;
  onView: (view: WarView) => void;
  wars: Feed<Wars>;
  insurgencies: Feed<Insurgencies>;
}) {
  const { t } = useTranslation();
  const card = (id: WarView) => ({ selected: view === id, onSelect: () => onView(id) });
  return (
    <div className="grid gap-4 stream:hidden lg:grid-cols-2 lg:gap-8">
      <CardGroup title={t('travel.factionWarfare.warzones')} age={wars.age}>
        {WARZONES.map((zone) => (
          <WarzoneCard
            key={zone}
            zone={zone}
            wars={wars.data}
            failed={wars.failed}
            {...card(zone)}
          />
        ))}
      </CardGroup>
      <CardGroup title={t('travel.factionWarfare.insurgencies')} age={insurgencies.age}>
        {PIRATES.map((pirate) => (
          <InsurgencyCard
            key={pirate}
            pirate={pirate}
            insurgencies={insurgencies.data}
            failed={insurgencies.failed}
            {...card(pirate)}
          />
        ))}
      </CardGroup>
    </div>
  );
}
