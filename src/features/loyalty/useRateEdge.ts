import { useTranslation } from 'react-i18next';
import { iskToneClass } from '@/features/character/format';
import { formatSignedPercent } from '@/lib/formatSignedPercent';

export function useRateEdge(
  figure: number | null,
  baseline: number | null
): { text: string; tone: string; beats: boolean } | null {
  const { t } = useTranslation();
  if (figure === null) return null;
  if (figure < 0)
    return { text: t('loyaltyStore.losesIsk'), tone: iskToneClass(figure), beats: false };
  if (baseline === null || baseline <= 0) return null;
  const edge = figure - baseline;
  return {
    text: formatSignedPercent((edge / baseline) * 100),
    tone: iskToneClass(edge),
    beats: edge >= 0,
  };
}
