import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { formatCount } from '@/lib/formatCount';
import type { OwnedStockChange } from '@/engine/industry/ownedStockOffer';

export function pendingUnits(
  changes: readonly Pick<OwnedStockChange, 'typeID' | 'to'>[],
  available: (id: number) => number,
  jobs: (id: number) => number
) {
  return changes.reduce(
    (sum, { typeID, to }) =>
      sum + Math.max(0, (to ?? 0) - Math.max(0, available(typeID) - jobs(typeID))),
    0
  );
}

export function useJobConfirmation() {
  const { t } = useTranslation();
  const [pending, setPending] = useState<{ quantity: number; apply: () => void } | null>(null);
  const request = useCallback((quantity: number, apply: () => void) => {
    if (quantity > 0) setPending({ quantity, apply });
    else apply();
  }, []);
  const dialog = pending && (
    <ConfirmDialog
      open
      danger={false}
      title={t('industry.jobOfferTitle')}
      body={t('industry.jobOfferBody', { quantity: formatCount(pending.quantity) })}
      actionLabel={t('industry.jobOfferAccept')}
      onClose={() => setPending(null)}
      onConfirm={async () => pending.apply()}
    />
  );
  return { request, dialog };
}
