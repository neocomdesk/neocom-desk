import { useTranslation } from 'react-i18next';
import { VisitorSignInCard } from '@/app/VisitorSignInCard';

export function SkillPlanVisitorNote() {
  const { t } = useTranslation();
  return <VisitorSignInCard>{t('plans.visitorNote')}</VisitorSignInCard>;
}
