import { useState, type ReactNode } from 'react';
import * as Icon from '@/components/ui/icons';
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
  framed = true,
  className: extra,
}: {
  kind: OrgKind;
  id: number;
  size: keyof typeof LOGO_SIZE;
  framed?: boolean;
  className?: string;
}) {
  const { pixels, className } = LOGO_SIZE[size];
  const src = kind === 'alliance' ? allianceLogoUrl(id, 64) : corporationLogoUrl(id, 64);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const box = cx(
    'shrink-0 rounded-xs',
    framed && 'border border-line bg-panel-2',
    className,
    extra
  );
  if (failedSrc === src) {
    const Glyph = kind === 'alliance' ? Icon.MailAlliance : Icon.Corporation;
    return (
      <span aria-hidden="true" className={cx(box, 'inline-flex items-center justify-center')}>
        <Glyph className="size-3/4" />
      </span>
    );
  }
  return (
    <img
      src={src}
      crossOrigin="anonymous"
      alt=""
      aria-hidden="true"
      loading="lazy"
      width={pixels}
      height={pixels}
      onError={() => setFailedSrc(src)}
      className={box}
    />
  );
}
