import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantNote } from '@/app/GrantNote';
import { SecurityStatus } from '@/components/SecurityStatus';
import { LiveNote } from '@/components/ui/LiveStatus';
import { plainTextActionClassName } from '@/components/ui/plainTextActionClassName';
import { OwnShipPicker } from '../OwnShipPicker';
import { FleetDialog } from './FleetDialog';
import { useHiddenFleet, useScanReport } from './reportStore';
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
  const members = useHiddenFleet();
  const esiFleet = useScanReport((state) => state.esiFleet.kind);
  const setFleet = useScanReport((state) => state.setFleet);
  const setShowOwnFleet = useScanReport((state) => state.setShowOwnFleet);
  const inFleet = members.length === 0 && esiFleet === 'member';
  const shown = members.length === 0 && esiFleet === 'boss';
  return (
    <>
      <span className="ml-2">
        {inFleet ? (
          t(`${REPORT}fleet.member`)
        ) : (
          <>
            {t(`${REPORT}fleet.lead`)}{' '}
            <span className="text-text">
              {members.length > 0
                ? t(`${REPORT}fleet.hidden`, { count: members.length })
                : t(`${REPORT}fleet.${shown ? 'shown' : 'none'}`)}
            </span>
          </>
        )}
      </span>
      <button
        type="button"
        className={plainTextActionClassName('touch:min-h-9 max-md:min-h-9')}
        onClick={() => {
          if (shown) setShowOwnFleet(false);
          else if (members.length === 0) setOpen(true);
          else {
            setFleet([]);
            setShowOwnFleet(true);
          }
        }}
      >
        {t(
          `${REPORT}fleet.${shown ? 'hideOwn' : members.length > 0 ? 'show' : inFleet ? 'pasteMember' : 'paste'}`
        )}
      </button>
      <FleetDialog open={open} onClose={() => setOpen(false)} ships={ships} />
    </>
  );
}
