import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, SearchInput } from '@/components/ui';
import type { PiData } from '@/sde/types';
import { Tier } from '../page/parts';
import { productOptions } from '../products';
import { Art } from './planParts';
import { productRowClassName } from './planStyles';

export function AddProductDialog({
  pi,
  taken,
  onPick,
  onClose,
}: {
  pi: PiData;
  taken: readonly number[];
  onPick: (typeId: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const products = useMemo(
    () =>
      productOptions(pi)
        .filter((product) => !taken.includes(product.typeId))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [pi, taken]
  );
  const wanted = query.trim().toLowerCase();
  const shown = products.filter((product) => product.name.toLowerCase().includes(wanted));
  return (
    <Modal open onClose={onClose} title={t('piPlan.goalAdd')} sheetOnPhone>
      <div className="space-y-2">
        <SearchInput
          aria-label={t('piPlan.page.goal.find')}
          placeholder={t('piPlan.page.goal.find')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <ul className="h-80 overflow-y-auto">
          {shown.map((product) => (
            <li key={product.typeId}>
              <button
                type="button"
                className={productRowClassName}
                onClick={() => onPick(product.typeId)}
              >
                <Art typeId={product.typeId} size={24} />
                <span className="min-w-0 flex-1 text-accent">{product.name}</span>{' '}
                <Tier tier={product.tier} />
              </button>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="py-3 text-sm text-text-dim">{t('piPlan.goalNoResults')}</li>
          )}
        </ul>
      </div>
    </Modal>
  );
}
