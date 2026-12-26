import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Panel, Spinner } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { writeToClipboard } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import type { Fact } from './summary';
import { REPORT } from './text';

export function SummaryPanel({
  facts,
  since,
  comms,
  located,
}: {
  facts: readonly Fact[];
  since: string | null;
  comms: string | null;
  located: string | null;
}) {
  const { t } = useTranslation();
  return (
    <div role="region" aria-label={t(`${REPORT}summaryLabel`)}>
      <Panel padded={false}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 p-4 sm:grid-cols-3 lg:grid-cols-5">
          {facts.map((fact) => (
            <div key={fact.id} className="min-w-0">
              <dt className={eyebrowClassName}>{fact.label}</dt>
              <dd
                className={cx(
                  'text-xl font-semibold tabular-nums',
                  fact.tone === 'bad' ? 'text-danger' : 'text-text-dim'
                )}
              >
                {fact.value ?? <Spinner size="sm" label={t('common.loading')} showLabel />}
              </dd>
              {fact.value !== null && <dd className="text-xs text-text-dim">{fact.detail}</dd>}
            </div>
          ))}
        </dl>
        {since !== null && (
          <p className="border-t border-line px-4 py-2 text-sm">
            <span className="font-semibold text-warning">{t(`${REPORT}since.title`)}</span> {since}
          </p>
        )}
        {comms !== null && <Comms plain={comms} located={located} />}
      </Panel>
    </div>
  );
}

function Comms({ plain, located }: { plain: string; located: string | null }) {
  const { t } = useTranslation();
  const [include, setInclude] = useState(false);
  const { copied: result, flash } = useCopyFeedback<{ line: string; ok: boolean }>(2000);
  const [failedLine, setFailedLine] = useState<string | null>(null);
  const line = include && located !== null ? located : plain;
  const outcome = result?.line === line ? result.ok : null;

  async function copy() {
    setFailedLine(null);
    try {
      await writeToClipboard(line);
      flash({ line, ok: true });
    } catch {
      flash({ line, ok: false });
      setFailedLine(line);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line bg-panel-2 px-4 py-2">
      <p
        data-testid="comms-line"
        className="min-w-0 basis-full font-mono text-xs text-text select-all sm:flex-1 sm:basis-0"
      >
        {line}
      </p>
      {located !== null && (
        <label className={cx(touchCheckboxLabelClassName, 'gap-2 text-xs')}>
          <Checkbox checked={include} onChange={(event) => setInclude(event.target.checked)} />
          {t(`${REPORT}comms.includeLocation`)}
        </label>
      )}
      <Button size="sm" onClick={() => void copy()}>
        {outcome === true ? <Icon.Done /> : <Icon.CopyToClipboard />}{' '}
        {t(`${REPORT}comms.${outcome === null ? 'copy' : outcome ? 'copied' : 'failed'}`)}
      </Button>
      {failedLine === line && (
        <InlineError className="basis-full">{t(`${REPORT}comms.copyFailed`)}</InlineError>
      )}
    </div>
  );
}
