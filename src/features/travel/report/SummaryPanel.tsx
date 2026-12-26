import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Spinner } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { writeToClipboard } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import type { Fact } from './summary';
import { R } from './text';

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
    <section aria-label={t(`${R}summaryLabel`)} className="rounded-xs border border-line bg-panel">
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
            <dd className="text-xs text-text-dim">{fact.detail}</dd>
          </div>
        ))}
      </dl>
      {since !== null && (
        <p className="border-t border-line px-4 py-2 text-sm">
          <span className="font-semibold text-warning">{t(`${R}since.title`)}</span> {since}
        </p>
      )}
      {comms !== null && <Comms key={comms} plain={comms} located={located} />}
    </section>
  );
}

function Comms({ plain, located }: { plain: string; located: string | null }) {
  const { t } = useTranslation();
  const [include, setInclude] = useState(false);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const line = include && located !== null ? located : plain;

  async function copy() {
    try {
      await writeToClipboard(line);
      setState('copied');
    } catch {
      setState('failed');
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
        <label className="inline-flex min-h-9 items-center gap-2 text-xs md:min-h-0">
          <Checkbox
            checked={include}
            onChange={(event) => {
              setInclude(event.target.checked);
              setState('idle');
            }}
          />
          {t(`${R}comms.includeLocation`)}
        </label>
      )}
      <Button size="sm" onClick={() => void copy()}>
        {state === 'copied' ? <Icon.Done /> : <Icon.CopyToClipboard />}{' '}
        {t(state === 'copied' ? `${R}comms.copied` : `${R}comms.copy`)}
      </Button>
      {state === 'failed' && (
        <p role="alert" className="basis-full text-xs text-danger">
          {t(`${R}comms.copyFailed`)}
        </p>
      )}
    </div>
  );
}
