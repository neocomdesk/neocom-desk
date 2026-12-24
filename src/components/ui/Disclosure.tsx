import { eyebrowClassName } from './eyebrowClassName';
import { Fragment, type ReactNode, type Ref } from 'react';
import { cx } from '@/lib/cx';
import { Collapse } from './Collapse';
import {
  focusRingClassName,
  focusRingInsetClassName,
  rowInteractiveClassName,
} from './controlStyles';
import * as Icon from './icons';

interface DisclosureProps {
  label: ReactNode;
  labelAccessory?: ReactNode;
  trailing?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
  className?: string;
  heading?: boolean;
}

export function Caret({ expanded, opensUp = false }: { expanded: boolean; opensUp?: boolean }) {
  const Glyph = expanded ? Icon.Expanded : Icon.Descend;
  return (
    <Glyph
      size={Icon.ICON_SIZE.sm}
      aria-hidden="true"
      className={`shrink-0 text-text-faint ${expanded && opensUp ? 'rotate-180' : ''}`}
    />
  );
}

/** @summary A bare caret button that folds something away, for a row that has other controls. */
export function CaretToggle({
  expanded,
  label,
  onClick,
  toggleRef,
  dense = false,
}: {
  expanded: boolean;
  label: string;
  onClick: () => void;
  toggleRef?: Ref<HTMLButtonElement>;
  dense?: boolean;
}) {
  return (
    <button
      ref={toggleRef}
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      onClick={onClick}
      className={cx(
        'flex shrink-0 items-center justify-center',
        dense ? 'size-9 md:size-6 touch:size-9' : 'size-9',
        focusRingClassName
      )}
    >
      <Caret expanded={expanded} />
    </button>
  );
}

/** @summary A labelled row that folds its body away: the whole row toggles, with an optional figure at the right. */
export function Disclosure({
  label,
  labelAccessory,
  trailing,
  expanded,
  onToggle,
  children,
  className = '',
  heading = false,
}: DisclosureProps) {
  const Header = heading ? 'h3' : Fragment;
  const labelContent = (
    <span className={cx(eyebrowClassName, 'flex min-w-0 items-center gap-1.5')}>
      <Caret expanded={expanded} />
      {label}
    </span>
  );
  const trailingContent = trailing !== undefined && (
    <span className="text-[0.6875rem] font-medium tabular-nums text-text">{trailing}</span>
  );
  const body = (
    <Collapse
      open={expanded}
      closeInstantly
      className="divide-y divide-line border-t border-line bg-panel-2"
    >
      {children}
    </Collapse>
  );

  if (labelAccessory !== undefined) {
    return (
      <div className={className}>
        <div
          onClick={onToggle}
          className={cx(
            'flex min-h-9 w-full cursor-pointer items-center gap-1.5 px-2.5 py-1.5 md:min-h-0',
            rowInteractiveClassName
          )}
        >
          <button
            type="button"
            aria-expanded={expanded}
            className={cx('text-left', focusRingClassName)}
          >
            {labelContent}
            {trailing !== undefined && <span className="sr-only">{trailing}</span>}
          </button>
          <span className="flex items-center" onClick={(e) => e.stopPropagation()}>
            {labelAccessory}
          </span>
          <span className="ml-auto" aria-hidden="true">
            {trailingContent}
          </span>
        </div>
        {body}
      </div>
    );
  }

  return (
    <div className={className}>
      <Header>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className={cx(
            'flex min-h-9 w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left md:min-h-0',
            rowInteractiveClassName,
            focusRingInsetClassName
          )}
        >
          {labelContent}
          {trailingContent}
        </button>
      </Header>
      {body}
    </div>
  );
}
