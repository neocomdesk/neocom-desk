import type { ReactNode } from 'react';
import type { BattleGroupKind } from '@/engine/losses/battle';
import { allianceLogoUrl, corporationLogoUrl } from '@/lib/eveImages';
import { cx } from '@/lib/cx';
import { AllianceLink, CorporationLink } from './EntityLink';

export type OrgKind = BattleGroupKind;

const LOGO_SIZE = {
  sm: { pixels: 20, className: 'size-5' },
  md: { pixels: 24, className: 'size-6' },
  lg: { pixels: 40, className: 'size-10' },
} as const;

export function OrgLink({
  kind,
  id,
  className,
  children,
}: {
  kind: OrgKind;
  id: number;
  className?: string;
  children: ReactNode;
}) {
  const Link = kind === 'alliance' ? AllianceLink : CorporationLink;
  return (
    <Link id={id} className={className}>
      {children}
    </Link>
  );
}

export function OrgLogo({
  kind,
  id,
  size,
}: {
  kind: OrgKind;
  id: number;
  size: keyof typeof LOGO_SIZE;
}) {
  const { pixels, className } = LOGO_SIZE[size];
  return (
    <img
      src={kind === 'alliance' ? allianceLogoUrl(id, 64) : corporationLogoUrl(id, 64)}
      crossOrigin="anonymous"
      alt=""
      aria-hidden="true"
      loading="lazy"
      width={pixels}
      height={pixels}
      className={cx('shrink-0 rounded-xs border border-line bg-panel-2', className)}
    />
  );
}
