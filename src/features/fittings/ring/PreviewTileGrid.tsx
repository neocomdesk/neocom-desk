import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Radio, Spinner } from '@/components/ui';
import { cx } from '@/lib/cx';

export const PREVIEW_CLASS = 'h-9 w-full rounded-xs md:h-14';

export interface PreviewTile<T> {
  key: string | number;
  id: T;
  name: string;
  preview: ReactNode;
  detail?: ReactNode;
}

export function PreviewTileGrid<T>({
  label,
  tiles,
  current,
  onPick,
  busy = false,
  footed = false,
}: {
  label: string;
  tiles: readonly PreviewTile<T>[];
  current: T | undefined;
  onPick: (id: T) => void;
  busy?: boolean;
  footed?: boolean;
}) {
  const { t } = useTranslation();
  const group = useId();
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector(':checked')?.parentElement?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <ul
      ref={list}
      role="radiogroup"
      aria-label={label}
      aria-busy={busy || undefined}
      className="grid grid-cols-4 gap-1.5 md:grid-cols-3"
    >
      {tiles.map(({ key, id, name, preview, detail }) => {
        const on = id === current;
        return (
          <li key={key} className="relative flex">
            <label
              className={cx(
                'flex w-full min-w-0 cursor-pointer flex-col gap-1 rounded-xs border p-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent',
                on ? 'border-accent bg-accent/15' : 'border-line hover:border-line-bright'
              )}
            >
              <Radio
                name={group}
                checked={on}
                onChange={(event) => {
                  onPick(id);
                  if (footed) event.target.scrollIntoView?.({ block: 'nearest' });
                }}
                className={cx('sr-only', footed && 'scroll-mt-2 scroll-mb-44')}
              />
              {preview}
              <span
                className={cx(
                  'line-clamp-3 text-xs leading-tight wrap-break-word',
                  on && 'text-accent'
                )}
              >
                <bdi>{name}</bdi>
              </span>
              {detail}
            </label>
            {on && busy && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xs bg-panel/70">
                <Spinner size="md" showLabel label={t('common.loadingEllipsis')} />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
