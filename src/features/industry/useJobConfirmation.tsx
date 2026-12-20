import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { formatCount } from '@/lib/formatCount';
import type { OwnedStockWrite } from '@/engine/industry/ownedStockOffer';

export type JobOfferWrite =
  | { kind: 'row'; typeID: number; to: number }
  | { kind: 'all'; changes: readonly OwnedStockWrite[] };

export function useJobConfirmation(apply: (write: JobOfferWrite) => void) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<{ quantity: number; write: JobOfferWrite } | null>(null);
  const latestApply = useRef(apply);
  useEffect(() => {
    latestApply.current = apply;
  });
  const request = useCallback((quantity: number, write: JobOfferWrite) => {
    if (quantity > 0) setPending({ quantity, write });
    else latestApply.current(write);
  }, []);
  const dialog = pending && (
    <ConfirmDialog
      open
      danger={false}
      title={t('industry.jobOfferTitle')}
      body={t('industry.jobOfferBody', {
        count: pending.quantity,
        quantity: formatCount(pending.quantity),
      })}
      actionLabel={t('industry.jobOfferAccept')}
      onClose={() => setPending(null)}
      onConfirm={async () => latestApply.current(pending.write)}
    />
  );
  return { request, dialog };
}
