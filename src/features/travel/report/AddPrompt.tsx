import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { R } from './text';

export function AddPrompt({ kind }: { kind: 'scan' | 'local' }) {
  const { t } = useTranslation();
  return (
    <Panel title={t(`${R}add.${kind}Title`)}>
      <p className="text-sm text-text-dim">{t(`${R}add.${kind}Hint`)}</p>
    </Panel>
  );
}
