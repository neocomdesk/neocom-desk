import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from '@/components/ui';
import { FieldError } from '@/components/ui/FieldError';
import { settingsNumberClassName } from '@/features/settings/settingsFields';
import { cx } from '@/lib/cx';
import { isEnterCommit } from '@/lib/isEnterCommit';
import { parseDecimal } from '../goalPlannerFormat';

const COMMIT_DEBOUNCE_MS = 300;

export function UnitsInput({
  value,
  onCommit,
  label,
  form = false,
}: {
  value: number;
  onCommit: (value: number) => void;
  label: string;
  form?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const errorId = useId();
  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = (raw: string) => {
    clearTimeout(timer.current);
    const next = parseDecimal(raw);
    setInvalid(raw.trim() !== '' && next === null);
    if (next !== null && next !== value) onCommit(next);
  };

  return (
    <span className={cx('inline-flex flex-col', form ? 'items-start' : 'items-end')}>
      <TextInput
        size={form ? 'md' : 'sm'}
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-describedby={invalid ? errorId : undefined}
        aria-invalid={invalid || undefined}
        className={cx(
          form ? settingsNumberClassName : 'w-16 text-right tabular-nums',
          invalid && 'border-danger'
        )}
        value={text ?? String(value)}
        onChange={(event) => {
          const raw = event.target.value;
          setText(raw);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => settle(raw), COMMIT_DEBOUNCE_MS);
        }}
        onBlur={(event) => {
          settle(event.target.value);
          setText(null);
          setInvalid(false);
        }}
        onKeyDown={(event) => {
          if (isEnterCommit(event)) settle(event.currentTarget.value);
        }}
      />
      {invalid && (
        <FieldError id={errorId} className="mt-0.5 text-[0.6875rem]">
          {t('piPlan.numberInvalid')}
        </FieldError>
      )}
    </span>
  );
}
