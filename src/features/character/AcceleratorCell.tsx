import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EditableValue, IconButton } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import * as Icon from '@/components/ui/icons';
import type { CharacterAcceleratorRecord } from '@/db';
import { isAcceleratorLive, resolveAccelerator } from '@/engine/accelerator';
import { CharacterAcceleratorEditor } from '@/features/accelerator/CharacterAcceleratorEditor';
import { formatCountdown } from '@/lib/duration';
import { formatTimestamp } from '@/lib/timestamp';

interface AcceleratorCellProps {
  characterId: number;
  name: string;
  record: CharacterAcceleratorRecord | undefined;
  detectedBonus: number | null;
  timeZone: 'UTC' | undefined;
  compact?: boolean;
}

export function AcceleratorCell({
  characterId,
  name,
  record,
  detectedBonus,
  timeZone,
  compact = false,
}: AcceleratorCellProps) {
  const { t } = useTranslation();
  // eslint-disable-next-line react-hooks/purity -- display-only: the countdown reads the clock, like the Training column
  const now = Date.now();
  const state = resolveAccelerator(record, detectedBonus, now);

  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const interactedOutside = useRef(false);
  const editLabel = t('characters.acceleratorEdit', { name });
  let value;
  let hint;
  if (state.kind === 'manual') {
    value = t('characters.acceleratorManual', {
      bonus: state.bonus,
      left: formatCountdown((state.expiresAt - now) / 1000),
    });
    hint = t('characters.acceleratorEnds', {
      at: formatTimestamp(new Date(state.expiresAt), timeZone),
    });
  } else if (state.kind === 'detected') {
    value = t('characters.acceleratorDetected', { bonus: state.bonus });
    hint = t('characters.acceleratorDetectedHint');
  } else {
    value = <span className="text-text-dim">{t('characters.acceleratorNone')}</span>;
  }

  const content = (
    <PopoverContent
      align="start"
      aria-label={editLabel}
      className="w-80 space-y-3 p-3"
      onInteractOutside={(event) => {
        if (triggerRef.current?.contains(event.target as Node)) {
          event.preventDefault();
          return;
        }
        interactedOutside.current = true;
      }}
      onCloseAutoFocus={
        compact
          ? (event) => {
              event.preventDefault();
              if (!interactedOutside.current) triggerRef.current?.focus();
              interactedOutside.current = false;
            }
          : undefined
      }
    >
      {compact && hint && <p className="text-xs text-text-dim">{hint}</p>}
      <CharacterAcceleratorEditor
        characterId={characterId}
        record={isAcceleratorLive(record, now) ? record : undefined}
        detectedBonus={detectedBonus}
        editTimeOnOpen
      />
    </PopoverContent>
  );

  if (compact) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <EditableValue
            ref={triggerRef}
            label={editLabel}
            onEdit={() => setOpen((current) => !current)}
            className="-mx-1 -my-2.5"
          >
            {value}
          </EditableValue>
        </PopoverAnchor>
        {content}
      </Popover>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {hint ? <HintText content={hint}>{value}</HintText> : value}
      <Popover>
        <PopoverTrigger asChild>
          <IconButton
            icon={<Icon.Rename size={Icon.ICON_SIZE.sm} />}
            label={editLabel}
            size="sm"
            variant="plain"
          />
        </PopoverTrigger>
        {content}
      </Popover>
    </span>
  );
}
