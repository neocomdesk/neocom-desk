import { useTranslation } from 'react-i18next';
import { useTypeNames } from '@/features/character/useTypeNames';

export function useShipNames(shipTypeIds: number[]): (id: number) => string {
  const { t } = useTranslation();
  const names = useTypeNames(shipTypeIds);
  return (id) => names.get(id) ?? (names.size === 0 ? '…' : t('common.unknownType', { id }));
}
