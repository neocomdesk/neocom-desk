import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { REPORT } from './text';

export function AddPrompt({ kind }: { kind: 'scan' | 'local' }) {
  const { t } = useTranslation();
  return (
    <Panel title={t(`${REPORT}add.${kind}Title`)}>
      <p className="text-sm text-text-dim">{t(`${REPORT}add.${kind}Hint`)}</p>
    </Panel>
  );
}
