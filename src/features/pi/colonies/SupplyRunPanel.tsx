import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  CollapsiblePanel,
  DataAgeBadge,
  Disclosure,
  Eyebrow,
  Tooltip,
  TypeIcon,
} from '@/components/ui';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { toggleInSet } from '@/lib/sets';
import { DividedList } from '@/components/ui/DividedList';
import * as Icon from '@/components/ui/icons';
import type { CharacterPlanetDetail } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { colonyStorageContents } from '@/engine/pi/colonyPins';
import { haulManifest } from '@/engine/pi/haulManifest';
import { importedInputs } from '@/engine/pi/importedInputs';
import { multibuyText } from '@/engine/market/haulingPlan';
import { writeToClipboard } from '@/lib/clipboard';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { formatCount } from '@/lib/formatCount';
import type { PiCadenceDays } from '../cadencePref';
import { CadenceRow } from '../piControls';
import { PiProductLink } from '../PiProductLink';

export interface SupplyColony {
  key: string;
  characterName: string;
  planetName: string;
  detail: CharacterPlanetDetail | null;
  fetchedAt: Date | null;
}

interface SupplyRunPanelProps {
  colonies: readonly SupplyColony[];
  pi: PiData | null;
  haulDays: PiCadenceDays;
  unread: readonly string[];
}

export function SupplyRunPanel({ colonies, pi, haulDays, unread }: SupplyRunPanelProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [byPlanet, setByPlanet] = useState(false);
  const [chosenDays, setChosenDays] = useState<PiCadenceDays | null>(null);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(() => new Set());
  const { copied, flash } = useCopyFeedback<'ok' | 'failed'>(2000);
  if (!pi) return null;

  const entries = colonies.map((colony) => ({
    ...colony,
    inputs: colony.detail ? importedInputs(colony.detail.pins, pi) : null,
  }));
  const eligible = entries.flatMap(({ detail, inputs, ...e }) =>
    detail && inputs?.length ? [{ ...e, detail, inputs }] : []
  );
  if (eligible.length === 0) return null;

  const missing = entries.filter((e) => e.inputs === null);
  const included = eligible.filter((e) => !excluded.has(e.key));
  const blocked = missing.some((e) => !excluded.has(e.key));
  const days = chosenDays ?? haulDays;
  const manifest = haulManifest(included, days);
  const oldest = Math.min(...included.flatMap((e) => (e.fetchedAt ? [e.fetchedAt.getTime()] : [])));
  const characters = [...new Set(eligible.map((e) => e.characterName))];
  const volume = (m3: number) => t('piColonies.expanded.broughtInM3', { m3: formatCount(m3) });
  const totalVolume = manifest.volumeIncomplete
    ? t('piColonies.supply.volumeIncomplete', { volume: volume(manifest.m3) })
    : volume(manifest.m3);

  const toggle = (key: string) => setExcluded((current) => toggleInSet(current, key));
  const include = (key: string, label: string) => (
    <label className="flex items-center gap-2 text-xs touch:min-h-9">
      <span className={touchCheckboxLabelClassName}>
        <Checkbox checked={!excluded.has(key)} onChange={() => toggle(key)} />
      </span>
      <span className="min-w-0">{label}</span>
    </label>
  );

  const copyBlock = blocked
    ? t('piColonies.supply.missing')
    : manifest.lines.length === 0
      ? t('piColonies.supply.nothing')
      : null;
  const copy = () =>
    writeToClipboard(
      multibuyText(manifest.lines.map((l) => ({ name: l.name, quantity: l.units })))
    ).then(
      () => flash('ok'),
      () => flash('failed')
    );
  const copyButton = (
    <Button
      variant="accent"
      aria-disabled={copyBlock !== null}
      onClick={() => {
        if (!copyBlock) void copy();
      }}
    >
      <Icon.CopyToClipboard size={Icon.ICON_SIZE.sm} aria-hidden="true" />
      <span aria-live="polite">
        {t(
          copied === 'ok'
            ? 'piColonies.supply.copied'
            : copied === 'failed'
              ? 'piColonies.supply.copyFailed'
              : 'piColonies.supply.copy'
        )}
      </span>
    </Button>
  );

  return (
    <CollapsiblePanel
      title={t('piColonies.supply.title')}
      expanded={open}
      onToggle={() => setOpen(!open)}
      wrapMeta
      meta={
        <span className="text-[0.6875rem] font-normal text-text-dim normal-case tabular-nums">
          {[
            t('piColonies.supply.colonies', { count: included.length }),
            t('piColonies.supply.units', { units: formatCount(manifest.units) }),
            totalVolume,
          ].join(' · ')}
          {Number.isFinite(oldest) && (
            <DataAgeBadge date={new Date(oldest)} alwaysVisible className="ml-2 inline-flex" />
          )}
        </span>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <CadenceRow
            label={t('piColonies.supply.window')}
            hint={t('piColonies.supply.windowHint')}
            value={days}
            onChange={setChosenDays}
          />
          {copyBlock ? (
            <Tooltip content={copyBlock} openOnTap>
              {copyButton}
            </Tooltip>
          ) : (
            copyButton
          )}
        </div>

        <p className="text-xs text-text-dim">{t('piColonies.supply.fullRate')}</p>

        {missing.length > 0 && (
          <div className="flex flex-col gap-1">
            <p className="text-xs text-warning">{t('piColonies.supply.missing')}</p>
            {missing.map((e) => (
              <div key={e.key}>{include(e.key, `${e.characterName} · ${e.planetName}`)}</div>
            ))}
          </div>
        )}
        {unread.length > 0 && (
          <p className="text-xs text-warning">
            {t('piColonies.supply.unread', { names: unread.join(', ') })}
          </p>
        )}

        {manifest.lines.length === 0 && (
          <p className="text-xs text-text-dim">{t('piColonies.supply.nothing')}</p>
        )}
        {manifest.lines.length > 0 && (
          <DividedList as="ul">
            {manifest.lines.map((line) => (
              <li key={line.typeId} className="flex items-center gap-2 px-2 py-1.5 text-xs">
                <TypeIcon typeId={line.typeId} size={32} width={20} height={20} />
                <span className="min-w-0 flex-1 truncate">
                  <PiProductLink typeId={line.typeId}>{line.name}</PiProductLink>
                </span>
                <span className="text-right tabular-nums">
                  {t('piColonies.supply.units', { units: formatCount(line.units) })}
                  <span className="block text-text-dim">
                    {line.m3 === null ? t('piColonies.supply.volumeUnknown') : volume(line.m3)}
                  </span>
                </span>
              </li>
            ))}
          </DividedList>
        )}

        <Disclosure
          label={t('piColonies.supply.byPlanet')}
          expanded={byPlanet}
          onToggle={() => setByPlanet(!byPlanet)}
        >
          <div className="flex max-w-xl flex-col gap-3 px-2.5 py-2">
            {characters.map((characterName) => (
              <div key={characterName} className="flex flex-col gap-1">
                <Eyebrow>{characterName}</Eyebrow>
                {eligible
                  .filter((e) => e.characterName === characterName)
                  .map((e) => {
                    const stored = new Map(
                      colonyStorageContents(e.detail.pins, pi, null).map((c) => [c.typeId, c.units])
                    );
                    return (
                      <div key={e.key} className="border-t border-line pt-1">
                        {include(e.key, e.planetName)}
                        <ul className="pl-6 text-xs">
                          {(manifest.colonies.get(e.key) ?? []).map((line) => (
                            <li key={line.typeId} className="flex flex-wrap gap-x-2">
                              <span className="min-w-0 flex-1 truncate">
                                <PiProductLink typeId={line.typeId}>{line.name}</PiProductLink>
                              </span>
                              <span className="tabular-nums">
                                {t('piColonies.supply.units', { units: formatCount(line.units) })}
                              </span>
                              {stored.has(line.typeId) && (
                                <span className="w-full text-text-dim tabular-nums">
                                  {t('piColonies.supply.stored', {
                                    units: formatCount(stored.get(line.typeId)!),
                                  })}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        </Disclosure>
      </div>
    </CollapsiblePanel>
  );
}
