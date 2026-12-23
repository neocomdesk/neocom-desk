import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { FilterChip } from '@/components/ui/FilterChip';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { POSTED_AUDIENCE_KINDS } from '@/engine/fleets/postedAlert';
import type { CharacterRef } from './CharacterChipGrid';
import { FLEET_OP_TYPES } from '@/engine/fleets/types';
import { fleetOpPostedChoice } from './fleetOpPostedPrefs';
import { setFleetOpPostedChoice, type NotificationPreferencesValue } from './preferences';

function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="basis-full text-[0.6875rem] text-text-dim lg:w-20 lg:shrink-0 lg:basis-auto">
        {label}
      </span>
      {children}
    </div>
  );
}

function toggled<T>(held: readonly T[], entry: T): T[] {
  return held.includes(entry) ? held.filter((other) => other !== entry) : [...held, entry];
}

export function FleetOpPostedOptions({
  prefsValue,
  characters,
}: {
  prefsValue: NotificationPreferencesValue;
  characters: readonly CharacterRef[];
}) {
  const { t } = useTranslation();
  const choice = fleetOpPostedChoice(prefsValue);
  const change = (patch: Partial<typeof choice>) =>
    void setFleetOpPostedChoice(
      characters.map((character) => character.characterId),
      patch
    );
  const nothingAlerts = choice.audiences.length === 0 || choice.types.length === 0;
  return (
    <div className="space-y-2">
      <ChipRow label={t('settings.notifications.fleetOpPosted.postedTo')}>
        {POSTED_AUDIENCE_KINDS.map((kind) => (
          <FilterChip
            key={kind}
            label={t(`fleets.dialog.audience.${kind}`)}
            selected={choice.audiences.includes(kind)}
            onToggle={() => change({ audiences: toggled(choice.audiences, kind) })}
          />
        ))}
      </ChipRow>
      <ChipRow label={t('fleets.dialog.type')}>
        {FLEET_OP_TYPES.map((type) => (
          <FilterChip
            key={type}
            label={t(`fleets.op.type.${type}`)}
            selected={choice.types.includes(type)}
            onToggle={() => change({ types: toggled(choice.types, type) })}
          />
        ))}
      </ChipRow>
      <label className={`${tappableRowClassName} flex items-center gap-2 text-xs`}>
        <Checkbox
          checked={choice.flyableOnly}
          onChange={(event) => change({ flyableOnly: event.target.checked })}
        />
        {t('settings.notifications.fleetOpPosted.flyableOnly')}
      </label>
      {nothingAlerts && (
        <p role="status" className="text-xs text-warning">
          {t('settings.notifications.fleetOpPosted.nothingPicked')}
        </p>
      )}
    </div>
  );
}
