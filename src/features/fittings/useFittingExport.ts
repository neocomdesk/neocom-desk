import { useCallback } from 'react';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MARKET_TABS } from '@/app/pageTabs';
import { tabPath } from '@/lib/pageTabs';
import { writeToClipboard } from '@/lib/clipboard';
import { downloadTextFile, safeFileName } from '@/lib/download';
import type { IndustryFitImportState, MarketAppraiseState } from '@/lib/shortcuts';
import type { Fitting } from '@/engine/fittings/types';
import { fittingSharePayload } from '@/engine/fittings/fittingSharePayload';
import { createShareLink, existingShareLink } from '@/features/share/shareStore';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { isSyncConfigured } from '@/app/syncStatus';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import type { EsiEndpointId } from '@/esi/registry';
import { useAppraisalOwnedPref } from '@/features/market/appraisalOwnedPref';
import { loadHubFor } from '@/features/market/hub';
import {
  countOwned,
  loadOwnedLocations,
  ownedScopeLabel,
  ownedSelection,
} from '@/features/market/ownedScope';
import { getTradeHub } from '@/market/hubs';
import {
  exportFitting,
  fittingShareCode,
  fittingShareViewUrl,
  type FittingExportKind,
} from './fittingExportText';
import { isOnline } from '@/stores/network';
import type { NotifyFitting } from './useFittingNotice';

const ASSETS_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterAssets'];

export function useFittingExport(
  fitting: Fitting,
  notify: NotifyFitting,
  cloneImplants: readonly number[] = []
) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const lacksAssets = useCharacterLacksEndpoints(characterId, ASSETS_ENDPOINTS);
  const canSubtractOwned = characterId !== null && !lacksAssets;

  const encode = useCallback(() => fittingShareCode(fitting), [fitting]);
  const encoded = useAsyncLoad(encode);

  async function copy(kind: FittingExportKind) {
    try {
      const text = await exportFitting(kind, fitting, cloneImplants);
      if (text === null) {
        notify(t('fittings.export.tooLarge'), { tone: 'danger' });
        return;
      }
      await writeToClipboard(text);
      notify(t(`fittings.export.copied.${kind}`));
    } catch {
      notify(t('fittings.export.copyFailed'), { tone: 'danger' });
    }
  }

  async function copyMultibuyMinusOwned() {
    try {
      const ownedPref = useAppraisalOwnedPref.getState();
      const [, appraisalHubId] = await Promise.all([ownedPref.hydrate(), loadHubFor('appraisal')]);
      const hubStationId = getTradeHub(appraisalHubId)?.stationId ?? 0;
      const pref = useAppraisalOwnedPref.getState().value;
      const locations = await loadOwnedLocations();
      const selection = ownedSelection(pref, locations.placeSystems, hubStationId);
      const owned = countOwned(locations, selection, pref.includeShips);
      const placeName = ownedScopeLabel(selection, locations.systems, t);
      const text = await exportFitting('multibuy', fitting, cloneImplants, owned);
      if (text === null) return;
      if (text === '') {
        notify(t('fittings.export.allOwned'));
        return;
      }
      await writeToClipboard(text);
      notify(t('fittings.export.copied.multibuyMinusOwned', { station: placeName }));
    } catch {
      notify(t('fittings.export.copyFailed'), { tone: 'danger' });
    }
  }

  async function copyShareLink() {
    const code = encoded.status === 'ready' ? encoded.data : await fittingShareCode(fitting);
    if (code === null) {
      notify(t('fittings.export.tooLarge'), { tone: 'danger' });
      return;
    }
    let url = existingShareLink('fitting', code);
    const copyPermanentInstead = async (noticeKey: string) => {
      try {
        await writeToClipboard(fittingShareViewUrl(code));
        notify(t(noticeKey));
      } catch {
        notify(t('fittings.export.copyFailed'), { tone: 'danger' });
      }
    };
    if (url === null && !isOnline()) {
      await copyPermanentInstead('fittings.export.copied.permanentLinkOffline');
      return;
    }
    if (url === null) {
      if (characterId === null || !isSyncConfigured()) {
        notify(t('fittings.export.shareFailed'), { tone: 'danger' });
        return;
      }
      try {
        url = await createShareLink({
          type: 'fitting',
          payload: fittingSharePayload(code),
          reuseKey: code,
          characterId,
        });
      } catch {
        await copyPermanentInstead('fittings.export.copied.permanentLinkFallback');
        return;
      }
    }
    try {
      await writeToClipboard(url);
      notify(t('fittings.export.copied.shareLink'));
    } catch {
      notify(t('fittings.export.shareCopyRetry'), { tone: 'danger' });
    }
  }

  async function downloadEveXml() {
    try {
      const text = await exportFitting('eveXml', fitting);
      if (text === null) return;
      const filename = `${safeFileName(fitting.name, 'fitting')}.xml`;
      downloadTextFile(filename, text, 'application/xml;charset=utf-8');
      notify(t('fittings.export.downloaded.eveXml'));
    } catch {
      notify(t('fittings.export.downloadFailed'), { tone: 'danger' });
    }
  }

  async function openInAppraisal() {
    const text = await exportFitting('multibuy', fitting, cloneImplants);
    if (text === null) return;
    navigate(tabPath(MARKET_TABS, 'appraisal'), {
      state: { appraiseText: text, showOwnedControls: true } satisfies MarketAppraiseState,
    });
  }

  async function openManufacturePlan() {
    const text = await exportFitting('eft', fitting);
    if (text === null) return;
    navigate('/industry', {
      state: { fitImportText: text } satisfies IndustryFitImportState,
    });
  }

  return {
    canSubtractOwned,
    copy,
    copyMultibuyMinusOwned,
    copyShareLink,
    downloadEveXml,
    openInAppraisal,
    openManufacturePlan,
  };
}

export type FittingExport = ReturnType<typeof useFittingExport>;
