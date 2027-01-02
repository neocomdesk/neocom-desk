import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui';
import type { DiscordGuildItem } from '../../../../functions/src/discordInstallModel';
import { pickerItems } from './discordSettingsForm';

const NONE = '__none';

export function DiscordPicker({
  id,
  value,
  items,
  prefix,
  missingLabel,
  noneLabel,
  onChange,
}: {
  id: string;
  value: string | null;
  items: readonly DiscordGuildItem[];
  prefix: string;
  missingLabel: string;
  noneLabel: string;
  onChange: (value: string | null) => void;
}) {
  return (
    <Select value={value ?? NONE} onValueChange={(next) => onChange(next === NONE ? null : next)}>
      <SelectTrigger id={id} className="w-full sm:w-72">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{noneLabel}</SelectItem>
        {pickerItems(items, value).map((item) => (
          <SelectItem key={item.id} value={item.id}>
            {item.missing ? missingLabel : `${prefix}${item.name}`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
