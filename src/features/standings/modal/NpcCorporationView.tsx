import { useTranslation } from 'react-i18next';
import { EveMarkupText } from '@/components/EveMarkupText';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Eyebrow } from '@/components/ui';
import { FactionLink } from '@/features/entities';
import { websiteUrl } from '@/features/character/publicInfoStyles';
import type { PublicCorporationInfo } from '@/features/character/publicInfoData';
import { corporationLogoUrl } from '@/lib/eveImages';
import NpcInfoView from './NpcInfoView';
import { LoyaltyLine } from './NpcInfoBlocks';
import { useCorporationFaction, useLoyalty } from './useNpcInfo';

export default function NpcCorporationView({ data }: { data: PublicCorporationInfo }) {
  const { t } = useTranslation();
  const faction = useCorporationFaction(data.corporation_id).data;
  const loyalty = useLoyalty(data.corporation_id).data;
  const website = websiteUrl(data.url);
  const description = data.description?.trim() ?? '';
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <img
          src={corporationLogoUrl(data.corporation_id, 128)}
          crossOrigin="anonymous"
          alt=""
          width={64}
          height={64}
          className="size-12 shrink-0 rounded-xs border border-line sm:size-16"
        />
        <div className="flex min-w-32 flex-1 flex-col items-start gap-1">
          <p className="text-text-dim">[{data.ticker}]</p>
          {faction && <FactionLink id={faction.id}>{faction.name}</FactionLink>}
          {website && (
            <p>
              <ExternalLink href={website}>{t('publicInfo.website')}</ExternalLink>
            </p>
          )}
        </div>
        {loyalty && <LoyaltyLine stacked corporationId={data.corporation_id} model={loyalty} />}
      </div>
      <NpcInfoView
        kind="corporation"
        id={data.corporation_id}
        belowWhere={
          description !== '' && (
            <section className="space-y-1.5" aria-label={t('publicInfo.description')}>
              <Eyebrow as="h3">{t('publicInfo.description')}</Eyebrow>
              <div className="max-h-64 overflow-y-auto rounded-xs border border-line bg-bg p-3">
                <EveMarkupText markup={description} className="text-text" />
              </div>
            </section>
          )
        }
      />
    </div>
  );
}
