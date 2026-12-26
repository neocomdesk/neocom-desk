import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, TextInput, Tooltip } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { isSyncConfigured } from '@/app/syncStatus';
import {
  buildDscanSnapshot,
  dscanSnapshotReuseKey,
  MAX_DSCAN_SNAPSHOT_CHARS,
  type SnapshotSource,
} from '@/engine/pilotList/dscanSnapshot';
import { createShareLink, existingShareLink } from '@/features/share/shareStore';
import { writeToClipboard } from '@/lib/clipboard';
import { formatNumber } from '@/lib/numberLocale';
import { useCopyFeedback } from '@/lib/useCopyFeedback';

type ShareState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'failed' }
  | { status: 'copied'; url: string }
  | { status: 'manual'; url: string };

export function DscanShareControl({
  source,
  characterId,
}: {
  source: SnapshotSource;
  characterId: number | null;
}) {
  const { t } = useTranslation();
  const [share, setShare] = useState<ShareState>({ status: 'idle' });
  const { copied: feedback, flash } = useCopyFeedback<'copied' | 'failed'>(2000);
  const snapshot = buildDscanSnapshot(source);
  const key = snapshot.ok ? dscanSnapshotReuseKey(snapshot.value) : '';
  const [sharedKey, setSharedKey] = useState(key);
  if (key !== sharedKey) {
    setSharedKey(key);
    setShare({ status: 'idle' });
  }
  const tooLarge = !snapshot.ok && snapshot.reason === 'too-large';

  async function handleShare() {
    if (!snapshot.ok || characterId === null || share.status === 'saving') return;
    const reuseKey = key;
    let url = existingShareLink('dscan', reuseKey);
    if (url === null) {
      setShare({ status: 'saving' });
      try {
        url = await createShareLink({
          type: 'dscan',
          payload: snapshot.value,
          reuseKey,
          characterId,
        });
      } catch {
        setShare({ status: 'failed' });
        return;
      }
    }
    try {
      await writeToClipboard(url);
      setShare({ status: 'copied', url });
      flash('copied');
    } catch {
      setShare({ status: 'manual', url });
      flash('failed');
    }
  }

  async function handleCopyShareUrl(url: string) {
    try {
      await writeToClipboard(url);
      setShare({ status: 'copied', url });
      flash('copied');
    } catch {
      flash('failed');
    }
  }

  const tooltip = tooLarge
    ? t('travel.pilot.dscan.shareTooLarge', { max: formatNumber(MAX_DSCAN_SNAPSHOT_CHARS) })
    : share.status === 'saving'
      ? t('travel.pilot.dscan.shareSaving')
      : share.status === 'failed'
        ? t('travel.pilot.dscan.shareFailed')
        : share.status === 'copied'
          ? t('travel.pilot.dscan.shareCopied')
          : undefined;
  const button = (
    <Tooltip content={tooltip ?? null}>
      <Button
        size="sm"
        disabled={
          characterId === null || !isSyncConfigured() || !snapshot.ok || share.status === 'saving'
        }
        onClick={() => void handleShare()}
      >
        {feedback === 'copied' ? <Icon.Done /> : <Icon.Share />}{' '}
        {t(
          feedback === null ? 'travel.pilot.report.share' : `travel.pilot.report.comms.${feedback}`
        )}
      </Button>
    </Tooltip>
  );

  return (
    <>
      {button}
      {share.status === 'manual' && (
        <div className="flex w-full min-w-72 max-w-full items-center gap-2">
          <label htmlFor="pilot-dscan-share-url" className={eyebrowClassName}>
            {t('travel.pilot.dscan.shareReady')}
          </label>
          <TextInput
            id="pilot-dscan-share-url"
            size="sm"
            readOnly
            value={share.url}
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 flex-1 font-mono"
          />
          <Button size="sm" onClick={() => void handleCopyShareUrl(share.url)}>
            {t('travel.pilot.dscan.shareCopy')}
          </Button>
        </div>
      )}
    </>
  );
}
