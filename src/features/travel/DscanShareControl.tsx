import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, TextInput } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { isSyncConfigured } from '@/app/syncStatus';
import {
  buildDscanSnapshot,
  dscanSnapshotReuseKey,
  MAX_DSCAN_SNAPSHOT_CHARS,
} from '@/engine/pilotList/dscanSnapshot';
import type { PilotPaste } from '@/engine/pilotList/parsePilotPaste';
import { createShareLink, existingShareLink } from '@/features/share/shareStore';
import { writeToClipboard } from '@/lib/clipboard';
import { formatNumber } from '@/lib/numberLocale';

type DscanPaste = Extract<PilotPaste, { kind: 'dscan' }>;

type ShareState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'failed' }
  | { status: 'copied'; url: string }
  | { status: 'manual'; url: string };

export function DscanShareControl({
  paste,
  characterId,
}: {
  paste: DscanPaste;
  characterId: number | null;
}) {
  const { t } = useTranslation();
  const [share, setShare] = useState<ShareState>({ status: 'idle' });
  const [sharedPaste, setSharedPaste] = useState(paste);
  if (paste !== sharedPaste) {
    setSharedPaste(paste);
    setShare({ status: 'idle' });
  }
  const snapshot = buildDscanSnapshot(paste.text);
  const tooLarge = !snapshot.ok && snapshot.reason === 'too-large';

  async function handleShare() {
    if (!snapshot.ok || characterId === null || share.status === 'saving') return;
    const reuseKey = dscanSnapshotReuseKey(snapshot.value);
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
    } catch {
      setShare({ status: 'manual', url });
    }
  }

  async function handleCopyShareUrl(url: string) {
    try {
      await writeToClipboard(url);
      setShare({ status: 'copied', url });
    } catch {}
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
    <IconButton
      icon={share.status === 'copied' ? <Icon.Done /> : <Icon.Share />}
      label={t('travel.pilot.dscan.share')}
      tooltip={tooltip}
      visibleLabel={t('travel.pilot.dscan.share')}
      disabled={
        characterId === null || !isSyncConfigured() || !snapshot.ok || share.status === 'saving'
      }
      onClick={() => void handleShare()}
    />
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
