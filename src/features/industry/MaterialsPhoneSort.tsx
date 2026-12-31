import { useTranslation } from 'react-i18next';
import { NativeSelect } from '@/components/ui';

export type PhoneSort = 'plan' | 'total' | 'toBuy' | 'name';
const PHONE_SORTS: readonly PhoneSort[] = ['plan', 'total', 'toBuy', 'name'];

export function MaterialsPhoneSort({
  value,
  onChange,
}: {
  value: PhoneSort;
  onChange: (sort: PhoneSort) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      {t('industry.errands.sortLabel')}
      <NativeSelect
        size="sm"
        className="w-40 shrink-0"
        value={value}
        onChange={(event) => onChange(event.target.value as PhoneSort)}
      >
        {PHONE_SORTS.map((key) => (
          <option key={key} value={key}>
            {t(`industry.errands.sort.${key}`)}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}
