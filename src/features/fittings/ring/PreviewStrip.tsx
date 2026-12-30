import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';

interface PreviewStripProps {
  label: string;
  problem?: string | null;
  onRetry?: () => void;
  children: ReactNode;
}

export function PreviewStrip({ label, problem, onRetry, children }: PreviewStripProps) {
  const { t } = useTranslation();
  const strip = useRef<HTMLDivElement>(null);
  const retry = () => {
    strip.current?.focus({ preventScroll: true });
    onRetry?.();
  };
  return (
    <div
      ref={strip}
      role="group"
      aria-label={label}
      tabIndex={-1}
      className="sticky -bottom-3 -mx-3 -mb-3 border-t border-line bg-panel px-3 py-2 text-xs outline-none"
    >
      {children}
      <div role="status">
        {problem && (
          <p className="mt-1 flex items-center justify-between gap-3 text-warning">
            {problem}
            {onRetry && (
              <Button size="sm" className="shrink-0" onClick={retry}>
                {t('common.retry')}
              </Button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
