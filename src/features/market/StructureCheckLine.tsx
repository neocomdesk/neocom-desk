import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantMissingLink } from '@/app/GrantMissingLink';
import { GrantNote } from '@/app/GrantNote';
import { useEndpointsGranted } from '@/app/useGrantedScopes';
import {
  Button,
  IconButton,
  LiveNote,
  LiveStatus,
  Modal,
  plainTextActionClassName,
  Spinner,
} from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import * as Icon from '@/components/ui/icons';
import { InlineError } from '@/components/ui/InlineError';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { SolarSystemLookup } from '@/engine/market/orderBook';
import { STRUCTURE_CHECK_LIMIT, type StructurePlace } from '@/engine/market/structureCandidates';
import { permissionsForEndpoints, type EsiEndpointId } from '@/esi/registry';
import { loadStructureSummary } from '@/features/character/structures';
import { StationPicker, type PickedPlace } from '@/features/places/StationPicker';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { useAddedStructures } from './addedStructures';
import {
  STRUCTURE_MARKET_ENDPOINTS,
  type CheckedStructure,
  type StructureCheck,
} from './useStructureOrders';

const SEARCH_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterSearch'];
const RESULT_ORDER = { failed: 0, ok: 1, refused: 2 } as const;
const noStations = async () => [];

function countOf(check: StructureCheck, result: CheckedStructure['result']): number {
  return check.checked.filter((structure) => structure.result === result).length;
}

interface StructureCheckLineProps {
  check: StructureCheck;
  characterId: number | null;
  solarSystems: ReadonlyMap<number, SolarSystemLookup>;
}

export function StructureCheckLine({ check, characterId, solarSystems }: StructureCheckLineProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (check.status === 'off' || characterId === null) return null;

  const refused = countOf(check, 'refused');
  const failed = countOf(check, 'failed');
  const headline =
    check.status === 'locked'
      ? t('market.structures.locked')
      : check.status === 'checking'
        ? t('market.structures.checking')
        : check.checked.length === 0
          ? t('market.structures.none')
          : countOf(check, 'ok') === 0
            ? t('market.structures.noneRead')
            : t('market.structures.checked', { count: countOf(check, 'ok') });
  const gaps = [
    ...(refused > 0 ? [t('market.structures.noAccess', { count: refused })] : []),
    ...(check.status === 'ready' && check.skipped > 0
      ? [t('market.structures.more', { count: check.skipped })]
      : []),
  ];
  const notLoaded = failed > 0 ? t('market.structures.notLoaded', { count: failed }) : null;

  return (
    <div className={check.status === 'locked' ? 'stream:hidden' : undefined}>
      <LiveStatus>
        {check.status === 'ready'
          ? [headline, ...gaps, ...(notLoaded ? [notLoaded] : [])].join(' · ')
          : null}
      </LiveStatus>
      <span className="flex flex-wrap items-center gap-x-1.5">
        <button
          type="button"
          aria-haspopup="dialog"
          className={plainTextActionClassName('min-h-9 stream:hidden md:min-h-0')}
          onClick={() => setOpen(true)}
        >
          {headline}
        </button>
        <span className="hidden stream:inline">{headline}</span>
        {gaps.map((gap) => (
          <span key={gap}>· {gap}</span>
        ))}
        {notLoaded && <span className="text-warning">· {notLoaded}</span>}
      </span>
      {open && (
        <StructureCheckDialog
          check={check}
          characterId={characterId}
          solarSystems={solarSystems}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function StructureCheckDialog({
  check,
  characterId,
  solarSystems,
  onClose,
}: StructureCheckLineProps & { characterId: number; onClose: () => void }) {
  const { t } = useTranslation();
  const rows = [...check.checked].sort((a, b) => RESULT_ORDER[a.result] - RESULT_ORDER[b.result]);
  const canRecheck = rows.some(({ result }) => result !== 'ok');
  const focusAfterCommit = useFocusAfterCommit();

  function remove(structureId: number, row: HTMLElement | null) {
    const { value, setValue } = useAddedStructures.getState();
    focusAfterCommit(
      row?.nextElementSibling as HTMLElement | null,
      row?.previousElementSibling as HTMLElement | null,
      row?.closest<HTMLElement>('[role="dialog"]')
    );
    void setValue(value.filter(({ id }) => id !== structureId));
  }

  return (
    <Modal open onClose={onClose} title={t('market.structures.title')} placement="detail">
      <div className="space-y-4">
        {check.status === 'locked' ? (
          <GrantNote characterId={characterId} endpoints={STRUCTURE_MARKET_ENDPOINTS} />
        ) : (
          <>
            {rows.length === 0 ? (
              <p className="m-0 text-sm text-text-dim">
                {t(
                  check.status === 'checking'
                    ? 'market.structures.checking'
                    : 'market.structures.none'
                )}
              </p>
            ) : (
              <DividedList as="ul">
                {rows.map((structure) => (
                  <StructureRow
                    key={structure.id}
                    structure={structure}
                    system={solarSystems.get(structure.systemId)}
                    onRemove={remove}
                  />
                ))}
              </DividedList>
            )}
            {check.skipped > 0 && (
              <p className="m-0 text-xs text-text-dim">
                {t('market.structures.limit', { limit: STRUCTURE_CHECK_LIMIT })}
              </p>
            )}
            {canRecheck && (
              <Button size="sm" loading={check.rechecking} onClick={check.recheck}>
                {t('market.structures.recheck')}
              </Button>
            )}
            <AddStructure check={check} characterId={characterId} />
          </>
        )}
      </div>
    </Modal>
  );
}

function StructureRow({
  structure,
  system,
  onRemove,
}: {
  structure: CheckedStructure;
  system: SolarSystemLookup | undefined;
  onRemove: (structureId: number, row: HTMLElement | null) => void;
}) {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLLIElement>(null);
  return (
    <li ref={rowRef} className="flex items-center gap-3 px-3 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <p className="m-0 [overflow-wrap:anywhere]">{structure.name}</p>
        {system && (
          <p className="m-0 text-xs text-text-dim">
            {system.name} <SecurityStatus security={system.security} />
          </p>
        )}
      </div>
      <StructureResult structure={structure} />
      {structure.added && (
        <IconButton
          size="sm"
          tone="danger"
          label={t('market.structures.remove', { name: structure.name })}
          icon={<Icon.Close aria-hidden />}
          onClick={() => onRemove(structure.id, rowRef.current)}
        />
      )}
    </li>
  );
}

function StructureResult({ structure }: { structure: CheckedStructure }) {
  const { t } = useTranslation();
  if (structure.result === 'failed')
    return <span className="text-xs text-warning">{t('market.structures.rowNotLoaded')}</span>;
  if (structure.result === 'ok' && structure.sellCount > 0)
    return (
      <span className="text-xs whitespace-nowrap">
        {t('market.structures.selling', { count: structure.sellCount })}
      </span>
    );
  return (
    <span className="text-xs text-text-dim">
      {t(
        structure.result === 'refused'
          ? 'market.structures.rowNoAccess'
          : 'market.structures.notSelling'
      )}
    </span>
  );
}

function AddStructure({ check, characterId }: { check: StructureCheck; characterId: number }) {
  const { t } = useTranslation();
  const id = useId();
  const canSearch = useEndpointsGranted(SEARCH_ENDPOINTS);
  const [outside, setOutside] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  if (canSearch === undefined) return null;
  if (!canSearch)
    return (
      <p className="m-0 text-sm">
        {t('market.structures.add')} —{' '}
        <GrantMissingLink groups={permissionsForEndpoints(SEARCH_ENDPOINTS)} />
      </p>
    );

  async function add({ id: structureId, name }: PickedPlace) {
    setOutside(null);
    setFailed(false);
    setAdding(true);
    const summary = await loadStructureSummary(characterId, structureId).catch(() => null);
    setAdding(false);
    if (summary === null) {
      setFailed(true);
      return;
    }
    const place: StructurePlace = { id: structureId, name, systemId: summary.systemId };
    const { value, setValue } = useAddedStructures.getState();
    await setValue([...value.filter((entry) => entry.id !== structureId), place]);
    if (!check.isInScope(place)) setOutside(name);
  }

  return (
    <div className="space-y-1">
      <StationPicker
        id={id}
        structureCharacterId={characterId}
        loadStations={noStations}
        label={t('market.structures.add')}
        placeholder={t('market.structures.addPlaceholder')}
        optionsLabel={t('market.structures.addOptions')}
        picked={null}
        onPick={(place) => void add(place)}
      />
      <p className="m-0 text-xs text-text-dim">{t('market.structures.addHint')}</p>
      {adding && <Spinner size="sm" label={t('market.structures.checking')} showLabel />}
      {outside !== null && (
        <LiveNote className="m-0 text-xs">
          {t('market.structures.addedOutside', { name: outside })}
        </LiveNote>
      )}
      {failed && <InlineError>{t('market.structures.addFailed')}</InlineError>}
    </div>
  );
}
