import * as Icon from './icons';

/** @summary The faint caret ending a row that opens another page; accent while its `group` is hovered. */
export function RowCaret() {
  return (
    <Icon.Descend
      size={Icon.ICON_SIZE.sm}
      className="shrink-0 text-text-faint group-hover:text-accent group-focus-visible:text-accent"
      aria-hidden="true"
    />
  );
}
