import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantNote } from '@/app/GrantNote';
import { SecurityStatus } from '@/components/SecurityStatus';
import { Button } from '@/components/ui';
import { LiveNote } from '@/components/ui/LiveStatus';
import { textActionClassName } from '@/components/ui/textActionClassName';
import { OwnShipPicker } from '../OwnShipPicker';
import { FleetDialog } from './FleetDialog';
import { useScanReport } from './reportStore';
import type { ShipData } from './shipData';
import { REPORT } from './text';

export interface OwnShip {
  manualTypeId: number | null;
  autoTypeId: number | null;
  setTypeId: (id: number | null) => void;
}

export function ReportHeader({
  system,
  security,
  age,
  stale,
  ownShip,
  fleet,
  ships,
  share,
}: {
  system: string | null;
  security: number | null;
  age: string;
  stale: boolean;
  ownShip: OwnShip | null;
  fleet: boolean;
  ships: ShipData | undefined;
  share: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {system !== null && (
          <h2 className="flex items-baseline gap-2 text-xl font-semibold">
            {system} {security !== null && <SecurityStatus security={security} />}
          </h2>
        )}
        <p className="text-xs text-text-dim">
          {age}
          {stale && (
            <LiveNote as="span" className="ml-2 font-semibold text-warning">
              {t(`${REPORT}stale`)}
            </LiveNote>
          )}
        </p>
        {(ownShip !== null || fleet) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-text-dim">
            {ownShip !== null && (
              <OwnShipPicker
                typeId={ownShip.manualTypeId}
                autoTypeId={ownShip.autoTypeId}
                onChange={ownShip.setTypeId}
              />
            )}
            {fleet && <FleetLine ships={ships} />}
          </div>
        )}
        {ownShip !== null && ownShip.manualTypeId === null && (
          <div className="max-w-md">
            <GrantNote
              endpoints={['getCharacterShip']}
              title={t('travel.pilot.dscan.ownShip.grantTitle')}
            />
          </div>
        )}
      </div>
      {share}
    </header>
  );
}

function FleetLine({ ships }: { ships: ShipData | undefined }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const members = useScanReport((state) => state.fleet);
  const setFleet = useScanReport((state) => state.setFleet);
  return (
    <>
      <span className="ml-2">
        {t(`${REPORT}fleet.lead`)}{' '}
        <span className="text-text">
          {members.length === 0
            ? t(`${REPORT}fleet.none`)
            : t('travel.pilot.list.groupCount', { count: members.length })}
        </span>
      </span>
      {members.length === 0 ? (
        <Button size="sm" onClick={() => setOpen(true)}>
          {t(`${REPORT}fleet.paste`)}
        </Button>
      ) : (
        <button
          type="button"
          className={textActionClassName()}
          aria-label={t(`${REPORT}fleet.clearLabel`)}
          onClick={() => setFleet([])}
        >
          {t(`${REPORT}fleet.clear`)}
        </button>
      )}
      <FleetDialog open={open} onClose={() => setOpen(false)} ships={ships} />
    </>
  );
}
