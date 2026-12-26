import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, TextArea } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { parseFleetPaste } from '@/engine/pilotList/fleetPaste';
import { useScanReport } from './reportStore';
import type { ShipData } from './shipData';
import { REPORT } from './text';

export function FleetDialog({
  open,
  onClose,
  ships,
}: {
  open: boolean;
  onClose: () => void;
  ships: ShipData | undefined;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const setFleet = useScanReport((state) => state.setFleet);
  const members = ships === undefined ? [] : parseFleetPaste(text, ships.shipIdOf);

  function close() {
    setText('');
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={t(`${REPORT}fleet.title`)}
      dirty={text !== ''}
      footer={
        <DialogFooter>
          <Button onClick={close}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={members.length === 0}
            onClick={() => {
              setFleet(members);
              close();
            }}
          >
            {t(`${REPORT}fleet.hide`, { count: members.length })}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-2">
        <p id="fleet-paste-hint" className="text-sm text-text-dim">
          {t(`${REPORT}fleet.hint`)}
        </p>
        <TextArea
          rows={8}
          mono
          aria-label={t(`${REPORT}fleet.label`)}
          aria-describedby="fleet-paste-hint"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
    </Modal>
  );
}
