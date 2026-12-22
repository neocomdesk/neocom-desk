import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, Field, Fields, Modal, NativeSelect, Spinner } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { OfficeStockLine } from '@/engine/pi/customsOfficeStock';
import { loadPlanetChoices, saveCustomsOfficeLink } from '@/features/pi/customsOfficeLinks';
import { OfficeStockList } from '@/features/pi/OfficeStockList';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

export function LinkCustomsOfficeDialog({
  locationId,
  linkedPlanet,
  ownerIds,
  stock,
  typeNames,
  volumes,
  onClose,
}: {
  locationId: number;
  linkedPlanet: { planetId: number; name: string } | null;
  ownerIds: readonly number[];
  stock: readonly OfficeStockLine[];
  typeNames: ReadonlyMap<number, string>;
  volumes: ReadonlyMap<number, number>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number | null>(null);
  const owners = ownerIds.join(',');
  const load = useCallback(
    () => loadPlanetChoices(owners.split(',').filter(Boolean).map(Number)),
    [owners]
  );
  const { status, data } = useKeyedLoad(owners, load);
  const planets = data?.planets ?? [];
  const gone =
    linkedPlanet !== null && !planets.some(({ planetId }) => planetId === linkedPlanet.planetId);
  const planetId = picked ?? linkedPlanet?.planetId ?? planets[0]?.planetId ?? null;
  const unread = status === 'failed' || (data?.incomplete ?? false);
  const loading = status === 'loading';

  const save = (next: number | null) => {
    void saveCustomsOfficeLink(locationId, next);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t(linkedPlanet ? 'assets.customsOffice.change' : 'assets.customsOffice.title')}
      footer={
        <DialogFooter>
          {linkedPlanet && (
            <Button variant="danger" className="mr-auto" onClick={() => save(null)}>
              {t('assets.customsOffice.unlink')}
            </Button>
          )}
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          {planets.length > 0 && (
            <Button variant="primary" onClick={() => save(planetId)}>
              {t('assets.customsOffice.link')}
            </Button>
          )}
        </DialogFooter>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-text-dim">{t('assets.customsOffice.intro')}</p>
        {loading && <Spinner size="sm" showLabel label={t('assets.customsOffice.loading')} />}
        {unread && <InlineError>{t('assets.customsOffice.unread')}</InlineError>}
        {!loading && !unread && planets.length === 0 && (
          <EmptyState variant="inline" title={t('assets.customsOffice.noColonies')} />
        )}
        {planets.length > 0 && (
          <Fields variant="stacked">
            <Field label={t('assets.customsOffice.planet')} htmlFor="customs-office-planet">
              <NativeSelect
                id="customs-office-planet"
                value={planetId ?? ''}
                onChange={(event) => setPicked(Number(event.target.value))}
              >
                {gone && <option value={linkedPlanet.planetId}>{linkedPlanet.name}</option>}
                {planets.map((planet) => (
                  <option key={planet.planetId} value={planet.planetId}>
                    {planet.name} · {t(`pi.planetType.${planet.planetType}`)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </Fields>
        )}
        <section className="space-y-2">
          <h3 className={eyebrowClassName}>{t('assets.customsOffice.holds')}</h3>
          <OfficeStockList stock={stock} typeNames={typeNames} volumes={volumes} />
        </section>
      </div>
    </Modal>
  );
}
