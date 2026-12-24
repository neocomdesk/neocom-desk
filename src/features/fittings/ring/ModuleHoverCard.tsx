export function ModuleHoverCard({
  title,
  lines,
  notes,
  footer,
}: {
  title: string;
  lines: readonly string[];
  notes: readonly string[];
  footer: string;
}) {
  return (
    <div data-module-card className="w-full min-w-48 space-y-1.5 text-left">
      <div className="font-semibold text-text">{title}</div>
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
