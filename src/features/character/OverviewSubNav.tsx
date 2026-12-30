import { useRef, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLockedRoutes } from '@/app/useGrantedScopes';
import { useSrpNavVisible } from '@/features/corp/srp/useSrpNavVisible';
import type { AppRoutePath } from '@/app/routeScopes';
import { cx } from '@/lib/cx';
import { Tooltip } from '@/components/ui';
import { TabScrollFrame } from '@/components/ui/TabScrollFrame';
import {
  tabItemActiveClassName,
  tabItemClassName,
  tabItemIdleClassName,
  tabListClassName,
} from '@/components/ui/tabStyles';
import { useRevealCurrentLink } from '@/components/ui/useRevealCurrentLink';

function subNavClass({ isActive }: { isActive: boolean }): string {
  return cx(tabItemClassName, 'gap-1.5', isActive ? tabItemActiveClassName : tabItemIdleClassName);
}

const TAB_PATHS = [
  '/overview',
  '/clones',
  '/employment-history',
  '/srp',
] as const satisfies readonly AppRoutePath[];

function ClonesTab({ locked }: { locked: boolean }) {
  const { t } = useTranslation();
  const tab = (
    <NavLink to="/clones" className={subNavClass}>
      {t('nav.clones')}
      {locked && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-warning" />}
    </NavLink>
  );
  return locked ? (
    <Tooltip content={t('reauth.navLocked')}>
      <span className="inline-flex">{tab}</span>
    </Tooltip>
  ) : (
    tab
  );
}

export function OverviewSubNav({ trailing }: { trailing?: ReactNode }) {
  const { t } = useTranslation();
  const locked = useLockedRoutes(TAB_PATHS);
  const srpVisible = useSrpNavVisible();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useRevealCurrentLink(scrollerRef, `${pathname} ${srpVisible}`);

  return (
    <div className="flex items-stretch">
      <TabScrollFrame scrollerRef={scrollerRef} className="min-w-0 flex-1">
        <nav aria-label={t('nav.overview')} className={tabListClassName}>
          <NavLink to="/overview" className={subNavClass}>
            {t('nav.overview')}
          </NavLink>
          <ClonesTab locked={locked.has('/clones')} />
          <NavLink to="/employment-history" className={subNavClass}>
            {t('nav.employmentHistory')}
          </NavLink>
          {srpVisible && (
            <NavLink to="/srp" className={subNavClass}>
              {t('nav.srp')}
            </NavLink>
          )}
        </nav>
      </TabScrollFrame>
      {trailing && (
        <div className="flex shrink-0 items-center border-b border-line pr-1 pl-2">{trailing}</div>
      )}
    </div>
  );
}
