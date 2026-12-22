import { useState, type ComponentProps } from 'react';
import { cx } from '@/lib/cx';
import { TextArea } from './TextArea';

type LineNumberTextAreaProps = Omit<
  ComponentProps<typeof TextArea>,
  'value' | 'wrap' | 'onScroll' | 'mono' | 'bare'
> & {
  value: string;
  errorLines?: ReadonlySet<number>;
};

export function LineNumberTextArea({
  value,
  errorLines,
  className = '',
  ...rest
}: LineNumberTextAreaProps) {
  const [scrollTop, setScrollTop] = useState(0);
  const lineCount = value.split(/\r\n|\r|\n/).length;

  return (
    <div className="flex gap-1 text-xs leading-5">
      <div
        aria-hidden="true"
        className="relative min-w-6 shrink-0 select-none overflow-hidden rounded-xs bg-line/50 px-1 font-mono"
      >
        <span className="invisible">{lineCount}</span>
        <ol
          className="absolute top-0 right-0 left-0 pt-[calc(0.5rem_+_1px)] text-right tabular-nums"
          style={{ transform: `translateY(-${scrollTop}px)` }}
        >
          {Array.from({ length: lineCount }, (_, index) => {
            const error = errorLines?.has(index + 1);
            return (
              <li
                key={index}
                data-error={error || undefined}
                className={cx(
                  'px-1',
                  error ? 'bg-danger/20 font-semibold text-danger' : 'text-text-dim'
                )}
              >
                {index + 1}
              </li>
            );
          })}
        </ol>
      </div>
      <TextArea
        {...rest}
        mono
        value={value}
        wrap="off"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        className={cx('min-w-0 leading-5', className)}
      />
    </div>
  );
}
