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

/** @summary A paste box with line numbers, for input whose problems are reported by line. */
export function LineNumberTextArea({
  value,
  errorLines,
  className = '',
  ...rest
}: LineNumberTextAreaProps) {
  const [scrollTop, setScrollTop] = useState(0);
  const lineCount = value.split(/\r\n|\r|\n/).length;

  return (
    <div className="flex overflow-hidden rounded-xs border border-line-bright bg-panel-2 text-xs leading-5 has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-accent">
      <div
        aria-hidden="true"
        className="relative min-w-6 shrink-0 select-none overflow-hidden bg-line/50 px-1 font-mono"
      >
        <span className="invisible">{lineCount}</span>
        <ol
          className="absolute top-0 right-0 left-0 pt-2 text-right tabular-nums"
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
        bare
        value={value}
        wrap="off"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        className={cx(
          'block min-w-0 resize-y p-2 leading-5 text-text placeholder:whitespace-pre-wrap placeholder:text-text-dim focus-visible:outline-hidden!',
          className
        )}
      />
    </div>
  );
}
