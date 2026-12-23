import { useId, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from '@/components/ui';
import type { ControlSize } from '@/components/ui';
import { parseDecimal } from './goalPlannerFormat';
import { isEnterCommit } from '@/lib/isEnterCommit';

function parsePercent(text: string): number | null {
  const value = parseDecimal(text);
  return value !== null && value <= 100 ? value : null;
}

export interface PercentInputProps {
  value: number | null;
  onCommit: (percent: number) => void;
  onClear?: () => void;
  commitOn: 'change' | 'blur';
  'aria-label': string;
  'aria-describedby'?: string;
  placeholder?: string;
  autoFocus?: boolean;
  id?: string;
  size?: ControlSize;
  className?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
}

export function PercentInput({
  value,
  onCommit,
  onClear,
  commitOn,
  placeholder,
  autoFocus,
  id,
  size = 'sm',
  className = 'w-16',
  inputRef,
  ...aria
}: PercentInputProps) {
  const { t } = useTranslation();
  const [text, setText] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();
  const shown = text ?? (value === null ? '' : String(value));

  const settle = (raw: string, commit: boolean) => {
    if (raw.trim() === '') {
      setInvalid(false);
      if (commit && value !== null) onClear?.();
      return;
    }
    const percent = parsePercent(raw);
    setInvalid(percent === null);
    if (commit && percent !== null && percent !== value) onCommit(percent);
  };

  const describedBy = [aria['aria-describedby'], invalid ? errorId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <span className="inline-flex flex-col">
      <TextInput
        ref={inputRef}
        id={id}
        size={size}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-label={aria['aria-label']}
        aria-describedby={describedBy || undefined}
        aria-invalid={invalid || undefined}
        placeholder={placeholder}
        className={`${className} text-right tabular-nums ${invalid ? 'border-danger' : ''}`}
        value={shown}
        onChange={(event) => {
          setText(event.target.value);
          settle(event.target.value, commitOn === 'change');
        }}
        onBlur={(event) => {
          if (commitOn === 'blur') settle(event.target.value, true);
          setText(null);
          setInvalid(false);
        }}
        onKeyDown={(event) => {
          if (isEnterCommit(event) && commitOn === 'blur') settle(event.currentTarget.value, true);
        }}
      />
      {invalid && (
        <span id={errorId} className="mt-0.5 text-[0.6875rem] text-danger">
          {t('piPlan.percentInvalid')}
        </span>
      )}
    </span>
  );
}
