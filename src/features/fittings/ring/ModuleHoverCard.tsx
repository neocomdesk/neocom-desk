import { useTranslation } from 'react-i18next';
export function ModuleHoverCard({
  title,
  fKey,
  lines,
  notes,
  footer,
}: {
  title: string;
  fKey: string | null;
  lines: readonly string[];
  notes: readonly string[];
  footer: string;
}) {
  const { t } = useTranslation();
  return (
    <div data-module-card className="w-full min-w-48 space-y-1.5 text-left">
      <div className="flex items-start justify-between gap-3">
        <span className="font-semibold text-text">{title}</span>
        {fKey && (
          <kbd
            aria-label={t('fittings.ring.card.hotkey', { key: fKey })}
            className="shrink-0 border border-line-bright bg-bg px-1.5 text-xs text-text-dim"
          >
            {fKey}
          </kbd>
        )}
      </div>
      {lines.length > 0 && (
        <ul className="space-y-0.5 text-text-dim">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <ul className="space-y-0.5 text-xs text-text-dim">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <div className="pt-1 font-semibold text-text">{footer}</div>
    </div>
  );
}
