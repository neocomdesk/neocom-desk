import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from './IconButton';
import * as Icon from './icons';
import { SegmentedControl } from './SegmentedControl';
import { TableScroll } from './TableScroll';
import { useScrollEdges } from './useScrollEdges';

export function DataTablePhoneGroups({
  options,
  value,
  onChange,
  hiddenSort,
  children,
}: {
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  hiddenSort: { header: string; direction: 'asc' | 'desc' } | undefined;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { edges, pageScroll } = useScrollEdges(scrollerRef);
  useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
  }, [value]);
  const hasChips = options.length > 1;
  const hasArrows = edges.before || edges.after;
  return (
    <>
      {(hasChips || hiddenSort || hasArrows) && (
        <div className="mb-2 flex min-h-9 items-center justify-between gap-2">
          {hasChips ? (
            <SegmentedControl
              label={t('common.dataTable.columnGroups')}
              options={options}
              value={value}
              onChange={onChange}
            />
          ) : (
            <span />
          )}
          {hiddenSort && (
            <span className="ml-auto flex min-w-0 items-center gap-1 text-[0.6875rem] text-text-dim">
              <span className="sr-only">{t('common.dataTable.sortBy')}</span>
              <span className="truncate">{hiddenSort.header}</span>
              {hiddenSort.direction === 'asc' ? (
                <Icon.Ascending aria-hidden="true" size={Icon.ICON_SIZE.sm} />
              ) : (
                <Icon.Descending aria-hidden="true" size={Icon.ICON_SIZE.sm} />
              )}
            </span>
          )}
          {hasArrows && (
            <div className="flex gap-1">
              <IconButton
                size="sm"
                icon={<Icon.Back />}
                label={t('common.dataTable.earlierColumns')}
                disabled={!edges.before}
                onClick={() => pageScroll('before')}
              />
              <IconButton
                size="sm"
                icon={<Icon.Descend />}
                label={t('common.dataTable.moreColumns')}
                disabled={!edges.after}
                onClick={() => pageScroll('after')}
              />
            </div>
          )}
        </div>
      )}
      <TableScroll ref={scrollerRef}>{children}</TableScroll>
    </>
  );
}
