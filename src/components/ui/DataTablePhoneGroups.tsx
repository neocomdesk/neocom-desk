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
  children,
}: {
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { edges, pageScroll } = useScrollEdges(scrollerRef);
  useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
  }, [value]);
  return (
    <>
      <div className="mb-2 flex min-h-9 items-center justify-between gap-2">
        {options.length > 1 ? (
          <SegmentedControl
            label={t('common.dataTable.columnGroups')}
            options={options}
            value={value}
            onChange={onChange}
          />
        ) : (
          <span />
        )}
        {(edges.before || edges.after) && (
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
      <TableScroll ref={scrollerRef}>{children}</TableScroll>
    </>
  );
}
