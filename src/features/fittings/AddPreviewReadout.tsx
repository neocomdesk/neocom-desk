import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { StatChange } from '@/components/ui';
import { Well } from '@/components/ui/Well';
import { usePortalContainer } from '@/components/ui/portalContainer';
import type { AddPreview } from './useModuleAddPreview';
import { fixed1 } from '@/lib/fixedFormat';

const MAX_LISTED = 6;
const CARD_WIDTH_PX = 288;
const EDGE_PX = 8;

interface AddPreviewReadoutProps {
  preview: AddPreview;
  name: string;
  anchor: DOMRect;
}

function place(el: HTMLElement, anchor: DOMRect) {
  const { innerWidth, innerHeight } = window;
  const height = el.offsetHeight;
  const roomRight = innerWidth - anchor.right - EDGE_PX * 2;
  const roomLeft = anchor.left - EDGE_PX * 2;
  let left: number;
  let top = anchor.top;
  if (roomRight >= CARD_WIDTH_PX) {
    left = anchor.right + EDGE_PX;
  } else if (roomLeft >= CARD_WIDTH_PX) {
    left = anchor.left - EDGE_PX - CARD_WIDTH_PX;
  } else {
    left = Math.max(EDGE_PX, Math.min(anchor.left, innerWidth - CARD_WIDTH_PX - EDGE_PX));
    top =
      anchor.bottom + EDGE_PX + height <= innerHeight
        ? anchor.bottom + EDGE_PX
        : anchor.top - EDGE_PX - height;
  }
  top = Math.max(EDGE_PX, Math.min(top, innerHeight - height - EDGE_PX));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.style.visibility = 'visible';
}

export function AddPreviewBody({ preview, name }: { preview: AddPreview; name: string }) {
  const { t } = useTranslation();
  const { delta, fits, overage, canFly } = preview;
  const listed = delta.changes.slice(0, MAX_LISTED);
  const hidden = delta.count - listed.length;
  return (
    <>
      <p className="font-semibold">{t('fittings.add.preview.title', { name })}</p>
      {listed.length === 0 ? (
        <p className="text-text-dim">{t('fittings.variations.noChanges')}</p>
      ) : (
        <ul className="space-y-0.5">
          {listed.map((change) => (
            <li key={change.key}>
              <StatChange change={change} />
            </li>
          ))}
          {hidden > 0 && (
            <li className="text-text-dim">{t('fittings.add.preview.more', { count: hidden })}</li>
          )}
        </ul>
      )}
      <p className={fits && canFly ? 'text-text-dim' : 'text-warning'}>
        {[
          fits
            ? t('fittings.variations.fitsYes')
            : overage
              ? t('fittings.variations.stillOverBy', {
                  amount: fixed1(overage.amount),
                  resource: t(`fittings.list.${overage.resource}`),
                })
              : t('fittings.variations.fitsNo'),
          canFly ? t('fittings.variations.canFlyYes') : t('fittings.variations.canFlyNo'),
        ].join(' · ')}
      </p>
    </>
  );
}

export function AddPreviewReadout({ preview, name, anchor }: AddPreviewReadoutProps) {
  const container = usePortalContainer() ?? document.body;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) place(ref.current, anchor);
  }, [anchor, preview]);
  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      style={{ width: CARD_WIDTH_PX, visibility: 'hidden' }}
      className="pointer-events-none fixed z-50"
    >
      <Well className="space-y-1 text-xs shadow-lg shadow-black/50">
        <AddPreviewBody preview={preview} name={name} />
      </Well>
    </div>,
    container
  );
}
