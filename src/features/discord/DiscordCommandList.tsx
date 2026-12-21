import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';

const COMMANDS = [
  { name: '/tax', descriptionKey: 'discord.commands.tax', corpOnly: false },
  { name: '/srp', descriptionKey: 'discord.commands.srp', corpOnly: true },
  { name: '/pops', descriptionKey: 'discord.commands.pops', corpOnly: true },
  { name: '/ops', descriptionKey: 'discord.commands.ops', corpOnly: true },
] as const;

export function DiscordCommand({ children }: { children?: string }) {
  return (
    <code className="rounded-xs border border-line bg-panel-2 px-1.5 py-0.5 font-mono font-bold whitespace-nowrap text-text">
      {children}
    </code>
  );
}

export function DiscordCommandList() {
  const { t } = useTranslation();
  return (
    <ul className="space-y-1.5">
      {COMMANDS.map(({ name, descriptionKey, corpOnly }) => (
        <li key={name} className="flex items-start gap-3">
          <span className="w-14 shrink-0">
            <DiscordCommand>{name}</DiscordCommand>
          </span>
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            {t(descriptionKey)}
            {corpOnly && <Pill>{t('discord.commands.corpOnly')}</Pill>}
          </span>
        </li>
      ))}
    </ul>
  );
}
