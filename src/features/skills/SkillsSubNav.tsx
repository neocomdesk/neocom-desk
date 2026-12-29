import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SKILLS_VIEWS } from './skillsViews';
import { cx } from '@/lib/cx';
import {
  tabItemActiveClassName,
  tabItemClassName,
  tabItemIdleClassName,
  tabListClassName,
} from '@/components/ui/tabStyles';
import { TabScrollFrame } from '@/components/ui/TabScrollFrame';
import { revealInScroller } from '@/components/ui/tabScroll';

function subNavClass({ isActive }: { isActive: boolean }): string {
  return cx(tabItemClassName, isActive ? tabItemActiveClassName : tabItemIdleClassName);
}

export function SkillsSubNav() {
  const { t } = useTranslation();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const scroller = scrollerRef.current;
    const current = scroller?.querySelector('[aria-current="page"]');
    if (scroller && current) revealInScroller(scroller, current);
  }, [pathname]);

  return (
    <TabScrollFrame scrollerRef={scrollerRef}>
      <nav aria-label={t('nav.skills')} className={tabListClassName}>
        {SKILLS_VIEWS.map((view) => (
          <NavLink key={view.id} to={`/skills/${view.id}`} className={subNavClass}>
            {t(view.labelKey)}
          </NavLink>
        ))}
      </nav>
    </TabScrollFrame>
  );
}
