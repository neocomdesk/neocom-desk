import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EditableValue, IconButton, StatChip, TextInput } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { formatNumber } from '@/lib/numberLocale';
import { isEnterCommit } from '@/lib/isEnterCommit';
import { parseIskAmount } from '@/lib/isk';

export function LpBalanceChip({
  playerLp,
  typed,
  hasOwnBalance,
  onCommit,
}: {
  playerLp: number | null;
  typed: boolean;
  hasOwnBalance: boolean;
  onCommit: (lp: number | null) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const [refocus, setRefocus] = useState(false);
  const closed = useRef(true);
  const label = t(typed ? 'loyaltyStore.yourLpTyped' : 'loyaltyStore.yourLp');

  function close(save: boolean, focusBack: boolean) {
    if (closed.current) return;
    closed.current = true;
    if (save && draft !== null) {
      const parsed = draft.trim() === '' ? null : parseIskAmount(draft);
      if (draft.trim() === '' || parsed !== null)
        onCommit(parsed === null ? null : Math.round(parsed));
    }
    setDraft(null);
    setRefocus(focusBack);
  }

  return (
    <span className="inline-flex items-center gap-1">
      <StatChip
        label={label}
        emphasis
        value={
          draft === null ? (
            <EditableValue
              label={t('loyaltyStore.editLp')}
              focusOnMount={refocus}
              onFocused={() => setRefocus(false)}
              onEdit={(seed) => {
                closed.current = false;
                setDraft(seed ?? (playerLp === null ? '' : String(playerLp)));
              }}
            >
              {playerLp === null ? '—' : formatNumber(playerLp)}
            </EditableValue>
          ) : (
            <TextInput
              size="sm"
              inputMode="numeric"
              autoFocus
              aria-label={t('loyaltyStore.editLp')}
              className="w-24 text-right"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => close(true, false)}
              onKeyDown={(e) => {
                if (isEnterCommit(e)) {
                  e.preventDefault();
                  close(true, true);
                }
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  e.preventDefault();
                  close(false, true);
                }
              }}
            />
          )
        }
      />
      {typed && hasOwnBalance && (
        <IconButton
          size="sm"
          label={t('loyaltyStore.useMyLp')}
          icon={<Icon.Revert size={Icon.ICON_SIZE.sm} aria-hidden="true" />}
          onClick={() => onCommit(null)}
        />
      )}
    </span>
  );
}
