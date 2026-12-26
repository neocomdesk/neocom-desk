import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantNote } from '@/app/GrantNote';
import { SecurityStatus } from '@/components/SecurityStatus';
import { textActionClassName } from '@/components/ui/textActionClassName';
import { OwnShipPicker } from '../OwnShipPicker';
import { FleetDialog } from './FleetDialog';
import { useScanReport } from './reportStore';
import type { ShipData } from './shipData';
import { REPORT } from './text';

const linkClassName =
  'text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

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
            <span role="status" className="ml-2 font-semibold text-warning">
              {t(`${REPORT}stale`)}
            </span>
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
        <button type="button" className={linkClassName} onClick={() => setOpen(true)}>
          {t(`${REPORT}fleet.paste`)}
        </button>
      ) : (
        <button type="button" className={textActionClassName()} onClick={() => setFleet([])}>
          {t(`${REPORT}fleet.clear`)}
        </button>
      )}
      <FleetDialog open={open} onClose={() => setOpen(false)} ships={ships} />
    </>
  );
}
