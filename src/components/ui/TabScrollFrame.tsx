import { useEffect, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import * as Icon from './icons';
import { scrollEdges, wheelScrollDelta } from './tabScroll';
import { tabChevronClassName, tabScrollerClassName } from './tabStyles';
import { useScrollEdges } from './useScrollEdges';

interface TabScrollFrameProps {
  /** @summary Ref to the scrolling element, for revealing the current tab. */
  scrollerRef: RefObject<HTMLDivElement | null>;
  /** @summary The tab row: one element, a tablist or a nav. */
  children: ReactNode;
  className?: string;
}

/** @summary Sideways scroller for a tab row, with a chevron at each end that has more tabs. */
export function TabScrollFrame({ scrollerRef, children, className }: TabScrollFrameProps) {
  const { t } = useTranslation();
  const { edges, pageScroll } = useScrollEdges(scrollerRef);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent) => {
      const delta = wheelScrollDelta(event, scrollEdges(scroller));
      if (delta === null) return;
      event.preventDefault();
      scroller.scrollLeft += delta;
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [scrollerRef]);

  return (
    <div className={cx('relative', className)}>
      {(['before', 'after'] as const).map((side) =>
        edges[side] ? (
          <button
            key={side}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            aria-label={t(side === 'before' ? 'common.scrollTabsBefore' : 'common.scrollTabsAfter')}
            onClick={() => pageScroll(side)}
            className={cx(
              tabChevronClassName,
              'max-md:h-9 max-md:w-7 touch:h-9 touch:w-7',
              side === 'before' ? 'left-0.5' : 'right-0.5'
            )}
          >
            {side === 'before' ? (
              <Icon.Back className="size-3.5" />
            ) : (
              <Icon.Descend className="size-3.5" />
            )}
          </button>
        ) : null
      )}
      <div
        ref={scrollerRef}
        data-more-before={edges.before || undefined}
        data-more-after={edges.after || undefined}
        className={cx(tabScrollerClassName, 'tab-scroller-cued')}
      >
        {children}
      </div>
    </div>
  );
}
